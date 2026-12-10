import mysql from "mysql2/promise";

const globalForMysql = globalThis as unknown as {
  mysqlPool?: mysql.Pool;
};

export function getPool(): mysql.Pool {
  if (!globalForMysql.mysqlPool) {
    const host = process.env.MYSQL_HOST ?? "127.0.0.1";
    const useSsl =
      process.env.MYSQL_SSL === "true" ||
      host.includes("tidbcloud.com") ||
      host.includes("aivencloud.com");

    globalForMysql.mysqlPool = mysql.createPool({
      host,
      port: Number(process.env.MYSQL_PORT ?? 3306),
      user: process.env.MYSQL_USER ?? "root",
      password: process.env.MYSQL_PASSWORD ?? "",
      database: process.env.MYSQL_DATABASE ?? "explore_the_world",
      ...(useSsl
        ? {
            ssl: {
              minVersion: "TLSv1.2",
              rejectUnauthorized: true,
            },
          }
        : {}),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
  }
  return globalForMysql.mysqlPool;
}
