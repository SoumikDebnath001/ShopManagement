
//utility based imports
import chalk from 'chalk';
//necessary imports
import app from './src/app.js';
import config from "./src/config/config.js";
import connectToDatabase from "./src/config/database_connect.js";


import adminModel from "./src/Models/admin.model.js";
import employeeModel from "./src/Models/employee.model.js";
import refreshTokenModel from "./src/Models/refreshToken.model.js";

//establish database connection and start the server
connectToDatabase()
  // Unique indexes enforce "one admin only" and unique usernames/emails, so build
  // them explicitly (autoIndex is off in production).
  .then(() => Promise.all([adminModel, employeeModel, refreshTokenModel].map((m) => m.createIndexes())))
  .catch((error) => {
    console.error(chalk.red('Database startup failed:'), error.message);
    process.exit(1);
  });
app.listen(config.PORT, () => {
  console.log(chalk.green(`Server is running on port ${config.PORT}`));
});