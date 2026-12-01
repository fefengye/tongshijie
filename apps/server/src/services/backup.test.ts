import { describe, expect, test } from "vitest";
import { pgEnv } from "./backup.ts";

describe("备份用的连接环境", () => {
  test("连接串拆成 pg_dump 认的环境变量，用户名和密码里的转义字符被还原", () => {
    const env = pgEnv("postgres://us%40er:p%3Ass@db.example.com:5433/eye_exercise", { PATH: "/bin" });
    expect(env).toEqual({ PATH: "/bin", PGHOST: "db.example.com", PGPORT: "5433", PGUSER: "us@er", PGPASSWORD: "p:ss", PGDATABASE: "eye_exercise" });
  });

  test("没有端口和用户时不出对应的变量", () => {
    const env = pgEnv("postgres:///eye_exercise", {});
    expect(env).toEqual({ PGDATABASE: "eye_exercise" });
  });
});
