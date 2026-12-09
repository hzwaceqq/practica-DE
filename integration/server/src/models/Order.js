import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const Order = sequelize.define(
  "Order",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false, field: "user_id" },
    productId: { type: DataTypes.INTEGER, allowNull: false, field: "product_id" },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1, isInt: true },
    },
    totalPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      field: "total_price",
      validate: { min: 0 },
    },
    status: {
      type: DataTypes.ENUM("new", "completed", "cancelled"),
      allowNull: false,
      defaultValue: "new",
    },
    createdAt: { type: DataTypes.DATE, allowNull: false, field: "created_at" },
  },
  { tableName: "orders", timestamps: false },
);
