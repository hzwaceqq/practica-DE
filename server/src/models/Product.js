import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const Product = sequelize.define(
  "Product",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(180), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    stock: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0, isInt: true },
    },
    image: { type: DataTypes.STRING(255), allowNull: true },
    manufacturerName: { type: DataTypes.STRING(120), allowNull: true, field: "manufacturer_name" },
    composition: { type: DataTypes.STRING(255), allowNull: true },
    variants: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    categoryId: { type: DataTypes.INTEGER, allowNull: false, field: "category_id" },
  },
  { tableName: "products", timestamps: false },
);
