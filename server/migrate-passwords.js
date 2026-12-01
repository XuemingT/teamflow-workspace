import dotenv from "dotenv";
import mongoose from "mongoose";
import { hashPassword } from "./passwords.js";
import { TeamFlowUser } from "./models.js";
dotenv.config({ path: new URL(".env", import.meta.url) });
const mongoUrl = process.env.MONGO_URL || process.env.MONGO_CONNECTION_STRING;
if (!mongoUrl) throw new Error("MONGO_URL is required");
try {
  await mongoose.connect(mongoUrl);
  let migrated = 0;
  for await (const user of TeamFlowUser.find().select("+password").cursor()) {
    if (user.password.startsWith("scrypt$")) continue;
    const result = await TeamFlowUser.updateOne({ _id: user._id, password: user.password }, { $set: { password: await hashPassword(user.password) } });
    migrated += result.modifiedCount;
  }
  console.log(`Migrated ${migrated} passwords`);
} finally {
  await mongoose.disconnect();
}
