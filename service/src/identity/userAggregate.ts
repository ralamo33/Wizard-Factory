import { type User, userSchema } from "@app/domain";
import { Result } from "@praha/byethrow";

const parseUser = Result.parse(userSchema);

export type InvalidUser = Result.InferFailure<typeof parseUser>;

export class UserAggregate {
  readonly #state: User;

  private constructor(state: User) {
    this.#state = state;
  }

  static create(input: User): Result.Result<UserAggregate, InvalidUser> {
    return Result.pipe(
      parseUser(input),
      Result.map((user) => new UserAggregate(user)),
    );
  }

  get state(): User {
    return this.#state;
  }
}
