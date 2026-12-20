import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";

const db = new DynamoDBClient({});
const reply = (statusCode, message) => ({
  statusCode,
  headers: { "Access-Control-Allow-Origin": "*" },
  body: JSON.stringify({ message }),
});

export const handler = async (event) => {
  const claims = event.requestContext?.authorizer?.jwt?.claims;
  const taskId = event.pathParameters?.id;

  if (!claims || !String(claims["cognito:groups"]).includes("volunteer"))
    return reply(403, "Volunteers only");
  if (!taskId) return reply(400, "Missing task id");

  try {
    await db.send(new UpdateItemCommand({
      TableName: "Tasks1",
      Key: { taskID: { S: taskId } },
      UpdateExpression: "SET #s = :claimed, claimedBy = :user",
      ConditionExpression: "#s = :open",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: {
        ":claimed": { S: "CLAIMED" },
        ":open": { S: "OPEN" },
        ":user": { S: claims.sub },
      },
    }));
    return reply(200, "Claimed");
  } catch (err) {
    if (err.name === "ConditionalCheckFailedException")
      return reply(409, "Already claimed or not found");
    throw err;
  }
};
