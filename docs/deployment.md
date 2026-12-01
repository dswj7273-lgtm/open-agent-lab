# 部署和运维

## Docker Compose

~~~bash
docker compose up -d --build --wait
docker compose ps
~~~

默认入口为 [http://127.0.0.1:3080](http://127.0.0.1:3080)。先在本机访问并创建管理员。后端与数据库通过 Compose 网络通信；宿主机只发布 Web 端口。停服务用 `docker compose stop`，数据保存在命名卷 `db-data`。

可复制 `.env.example` 为 `.env` 修改配置。

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `APP_BIND_ADDRESS` | `127.0.0.1` | 宿主机 Web 绑定地址 |
| `APP_PORT` | `3080` | 宿主机 Web 端口 |
| `APP_TIMEZONE` | `Asia/Shanghai` | 学习日历和复习日期 |
| `DATABASE_PASSWORD` | 本机开发值 | PostgreSQL 初始化密码 |
| `APP_SETUP_TOKEN` | 空 | 设置后，首次注册须提供对应令牌 |
| `APP_SECURE_COOKIE` | `false` | HTTPS 入口建议设为 `true` |

面向网络部署时，先设置随机数据库密码和初始化令牌，并使用 HTTPS 入口。已有数据库的密码通过 PostgreSQL 单独调整，同时更新应用连接配置。构建镜像只复制基础课程和 Python 补充课程，完整资源包通过管理页面上传。服务启动时会将尚未安装的 Python 补充课加入现有两周计划。

## 备份与恢复

数据库备份包括账户、个人学习记录、课程和附件，存储时请限制文件访问。学习资源 ZIP 适合迁移课程。

~~~bash
mkdir -p backups
docker compose exec -T db pg_dump -U open_agent_lab -d open_agent_lab -Fc > backups/open-agent-lab.dump
~~~

恢复时，先将备份校验后导入一个已建好的空数据库，再通过 `DATABASE_URL` 将后端切换到恢复目标。下面的命令假定 `open_agent_lab_restore` 已经由运维创建，且数据库角色拥有写入权限。

~~~bash
docker compose exec -T db pg_restore -U open_agent_lab -d open_agent_lab_restore --exit-on-error < backups/open-agent-lab.dump
~~~

## 本地开发

本地准备 Java 21、Maven、Node.js 22.12+ 和 PostgreSQL。创建数据库后，按需设置 `DATABASE_URL`、`DATABASE_USER` 和 `DATABASE_PASSWORD`。

分别在两个终端运行：

~~~bash
cd agentpath-server
mvn spring-boot:run
~~~

~~~bash
cd agentpath-web
npm ci
npm run dev
~~~

Vite 的开发代理会把 `/api` 请求转发到本机 8080。生产构建可执行 `npm run build`。

## 隔离验收

以下命令在独立命名空间启动测试栈。测试脚本仅对全新数据库执行首次初始化。

~~~bash
export COMPOSE_PROJECT_NAME=open-agent-lab-check
export APP_PORT=3081
docker compose up -d --build --wait
python3 scripts/smoke-test.py
docker compose restart db server
docker compose up -d --wait
python3 scripts/smoke-test.py --verify-restart
docker compose down -v
~~~

最后一条命令删除该测试命名空间的数据库卷。请保留所需环境的卷。
