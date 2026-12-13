ALTER TABLE "users" ADD COLUMN "submission_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_owner_submission" UNIQUE("user_id","submission_id");