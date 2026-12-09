import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const User = sequelize.define(
  "User",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    login: { type: DataTypes.STRING(80), allowNull: false, unique: true },
    fullName: { type: DataTypes.STRING(180), allowNull: false, field: "full_name" },
    role: {
      type: DataTypes.ENUM("client", "manager", "admin"),
      allowNull: false,
      defaultValue: "client",
    },
  },
  { tableName: "users", timestamps: false },
);
