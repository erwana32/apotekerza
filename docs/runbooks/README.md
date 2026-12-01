# Runbooks

Step-by-step operational procedures. None is written yet. Planned: backup (the daily encrypted `pg_dump` to storage outside the server, `docs/architecture.md` section 10), restore, release, and rotating secrets.

Each runbook is `<name>.md` and states when to use it, the prerequisites, numbered steps with the exact commands, how to verify the result, and how to go back. A runbook never contains a secret.
