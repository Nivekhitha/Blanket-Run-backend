import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const reply = (statusCode, body) => ({
  statusCode,
  headers: { "Access-Control-Allow-Origin": "*" },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  const route = event.routeKey;
  const groups = String(event.requestContext?.authorizer?.jwt?.claims?.["cognito:groups"] ?? "");

  if (route === "GET /pins" || route === "GET /tasks") {
    const TableName = route === "GET /pins" ? "Pins" : "Tasks1";
    const { Items } = await db.send(new ScanCommand({ TableName }));
    return reply(200, Items);
  }

  if (route === "POST /tasks/{id}/status") {
    const sub = event.requestContext?.authorizer?.jwt?.claims?.sub;
    const taskID = event.pathParameters?.id;
    let status;
    try { status = JSON.parse(event.body ?? "{}")?.status; }
    catch { return reply(400, { message: "Invalid JSON" }); }

    const previous = { PICKED_UP: "CLAIMED", DELIVERED: "PICKED_UP" }[status];
    if (!groups.includes("volunteer")) return reply(403, { message: "Volunteers only" });
    if (!sub || !taskID || !previous) return reply(400, { message: "Bad request" });

    const update = {
      TableName: "Tasks1",
      Key: { taskID },
      UpdateExpression: "SET #s = :next",
      ConditionExpression: "#s = :prev AND claimedBy = :user",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: { ":next": status, ":prev": previous, ":user": sub },
    };

    try {
      if (status === "PICKED_UP") {
        await db.send(new UpdateCommand(update));
      } else {
        const { Items } = await db.send(new ScanCommand({ TableName: "Tasks1" }));
        const task = Items.find((t) => t.taskID === taskID);
        if (!task) return reply(404, { message: "Task not found" });
        await db.send(new TransactWriteCommand({ TransactItems: [
          { Update: update },
          { Update: {
            TableName: "Pins",
            Key: { pinID: task.needPinId },
            UpdateExpression: "SET quantity = quantity - :q",
            ExpressionAttributeValues: { ":q": task.quantity },
          } },
        ] }));
      }
    } catch (err) {
      if (["ConditionalCheckFailedException", "TransactionCanceledException"].includes(err.name))
        return reply(409, { message: "Not your task, or wrong status" });
      throw err;
    }
    return reply(200, { status });
  }

  if (!groups.includes("coordinator")) return reply(403, { message: "Coordinators only" });

  let body;
  try { body = JSON.parse(event.body ?? "{}"); }
  catch { return reply(400, { message: "Invalid JSON" }); }
  const quantity = body?.quantity;
  if (!Number.isInteger(quantity) || quantity <= 0)
    return reply(400, { message: "quantity must be a positive whole number" });

  if (route === "POST /pins") {
    const { type, name, lat, lng } = body;
    if (!["SUPPLY", "NEED"].includes(type) || !name || !Number.isFinite(lat) || !Number.isFinite(lng))
      return reply(400, { message: "Need type, name, lat, lng" });
    const pin = { pinID: randomUUID(), type, name, lat, lng, quantity };
    await db.send(new PutCommand({ TableName: "Pins", Item: pin }));
    return reply(201, pin);
  }

  if (route === "POST /tasks") {
    const { supplyPinId, needPinId } = body;
    if (!supplyPinId || !needPinId) return reply(400, { message: "Need both pin ids" });
    const task = { taskID: randomUUID(), supplyPinId, needPinId, quantity, status: "OPEN" };
    try {
      await db.send(new TransactWriteCommand({ TransactItems: [
        { Update: {
          TableName: "Pins",
          Key: { pinID: supplyPinId },
          UpdateExpression: "SET quantity = quantity - :q",
          ConditionExpression: "#t = :supply AND quantity >= :q",
          ExpressionAttributeNames: { "#t": "type" },
          ExpressionAttributeValues: { ":q": quantity, ":supply": "SUPPLY" },
        } },
        { ConditionCheck: {
          TableName: "Pins",
          Key: { pinID: needPinId },
          ConditionExpression: "#t = :need",
          ExpressionAttributeNames: { "#t": "type" },
          ExpressionAttributeValues: { ":need": "NEED" },
        } },
        { Put: { TableName: "Tasks1", Item: task } },
      ] }));
    } catch (err) {
      if (err.name === "TransactionCanceledException")
        return reply(409, { message: "Not enough stock, wrong pin, or a conflict" });
      throw err;
    }
    return reply(201, task);
  }

  return reply(404, { message: "Not found" });
};
