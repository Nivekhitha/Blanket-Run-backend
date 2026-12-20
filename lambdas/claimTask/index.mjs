import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const reply = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

export const handler = async (event) => {
  const taskID = event.pathParameters?.id;
  const sub = event.requestContext?.authorizer?.jwt?.claims?.sub;
  const groups = String(
    event.requestContext?.authorizer?.jwt?.claims?.["cognito:groups"] ?? "",
  );

  if (!groups.includes("volunteer")) {
    return reply(403, { message: "Volunteers only" });
  }
  if (!sub || !taskID) {
    return reply(400, { message: "Bad request" });
  }

  try {
    await db.send(new UpdateCommand({
      TableName: "Tasks1",
      Key: { taskID },
      UpdateExpression: "SET status = :claimed, claimedBy = :sub",
      ConditionExpression: "status = :open",
      ExpressionAttributeValues: {
        ":claimed": "CLAIMED",
        ":sub": sub,
        ":open": "OPEN",
      },
    }));
  } catch (err) {
    if (err.name === "ConditionalCheckFailedException") {
      return reply(409, { message: "Task is no longer available" });
    }
    throw err;
  }

  return reply(200, { status: "CLAIMED" });
};
