import mongoose, { Document, Schema } from "mongoose";

export interface TaskCounterDocument extends Document {
  workspace: mongoose.Types.ObjectId;
  seq: number;
}

const taskCounterSchema = new Schema<TaskCounterDocument>({
  workspace: {
    type: Schema.Types.ObjectId,
    ref: "Workspace",
    required: true,
    unique: true,
  },
  seq: {
    type: Number,
    default: 0,
  },
});

const TaskCounterModel = mongoose.model<TaskCounterDocument>(
  "TaskCounter",
  taskCounterSchema
);

export default TaskCounterModel;

