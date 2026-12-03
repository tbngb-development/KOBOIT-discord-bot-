/**
 * PM2 process definition for the KOOI Discord notification service.
 *
 * Host layout (production):
 *   /srv/apps/notification-hub/
 *     current -> releases/vX.Y.Z
 *     releases/vX.Y.Z/
 *     shared/.env
 *     logs/
 *
 * Keep `instances: 1`. The duplicate-event guard is process-local; running more
 * than one instance could post the same event to Discord twice.
 */
module.exports = {
  apps: [
    {
      name: "kooi-discord-notifications",
      script: "/srv/apps/notification-hub/current/dist/server.js",
      cwd: "/srv/apps/notification-hub/current",
      instances: 1,
      exec_mode: "fork",
      watch: false,
      autorestart: true,
      env: {
        NODE_ENV: "production",
      },
      env_production: {
        NODE_ENV: "production",
      },
      error_file: "/srv/apps/notification-hub/logs/error.log",
      out_file: "/srv/apps/notification-hub/logs/out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      max_memory_restart: "512M",
      restart_delay: 5000,
      max_restarts: 10,
      kill_timeout: 10000,
    },
  ],
};
