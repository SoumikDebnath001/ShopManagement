
//utility based imports
import chalk from 'chalk';
//necessary imports
import app from './src/app.js';
import config from "./src/config/config.js";
import connectToDatabase, { disconnectFromDatabase } from "./src/config/database_connect.js";


import adminModel from "./src/Models/admin.model.js";
import employeeModel from "./src/Models/employee.model.js";
import refreshTokenModel from "./src/Models/refreshToken.model.js";
import noteModel from "./src/Models/note.model.js";
import categoryModel from "./src/Models/category.model.js";
import subCategoryModel from "./src/Models/subCategory.model.js";
import productModel from "./src/Models/product.model.js";
import customerModel from "./src/Models/customer.model.js";
import dueModel from "./src/Models/due.model.js";
import billModel from "./src/Models/bill.model.js";
import counterModel from "./src/Models/counter.model.js";
import restockModel from "./src/Models/restock.model.js";
import vendorModel from "./src/Models/vendor.model.js";
import orderModel from "./src/Models/order.model.js";

// Connect to the database and build indexes first, then accept requests, so no
// request ever arrives before the database is ready.
let server;
connectToDatabase()
  // Unique indexes enforce "one admin only" and unique usernames/emails, so build
  // them explicitly (autoIndex is off in production).
  .then(() => Promise.all([adminModel, employeeModel, refreshTokenModel, noteModel, categoryModel, subCategoryModel, productModel, customerModel, dueModel, billModel, counterModel, restockModel, vendorModel, orderModel].map((m) => m.createIndexes())))
  .then(() => {
    server = app.listen(config.PORT, () => {
      console.log(chalk.green(`Server is running on port ${config.PORT}`));
    });
    // Drop phones that stop answering mid-request instead of holding sockets open.
    server.requestTimeout = 30_000;
    server.headersTimeout = 15_000;
    server.keepAliveTimeout = 10_000;
  })
  .catch((error) => {
    console.error(chalk.red('Database startup failed:'), error.message);
    process.exit(1);
  });

// Stop cleanly (deploys, Ctrl+C): finish requests in progress, then close the database.
const shutdown = (signal) => {
  console.log(chalk.yellow(`${signal} received, shutting down…`));
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  (server ? new Promise((resolve) => server.close(resolve)) : Promise.resolve())
    .then(() => disconnectFromDatabase())
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
// A bug in one request must not take the whole shop offline unnoticed: log it.
process.on('unhandledRejection', (reason) => console.error(chalk.red('Unhandled rejection:'), reason));
