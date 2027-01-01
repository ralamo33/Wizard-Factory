-- The former rows are submissions, not accounts. Keep auth.* intact.
TRUNCATE TABLE "public"."users";--> statement-breakpoint
DROP POLICY "users are readable by everyone signed in" ON "users";--> statement-breakpoint
DROP POLICY "users are updated by their owner" ON "users";--> statement-breakpoint
DROP POLICY "users are deleted by their owner" ON "users";--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_owner_submission";--> statement-breakpoint
DROP INDEX "users_user_id_idx";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "name";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "age";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "order";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "sworn_on";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "submission_id";--> statement-breakpoint
ALTER TABLE "users" ADD PRIMARY KEY ("user_id");--> statement-breakpoint
CREATE POLICY "users are readable by their owner" ON "users" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((select auth.jwt())->>'sub') = user_id);