-- Custom SQL migration file, put your code below! --
GRANT USAGE ON SCHEMA public TO jobs_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "users" TO jobs_user;
