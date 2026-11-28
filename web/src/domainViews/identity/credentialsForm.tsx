import { useForm } from "@tanstack/react-form";
import { type Credentials, credentialsSchema } from "@wizard/domain";
import { type JSX, useId } from "react";

import { PillSubmitButton } from "../../genericComponents/pill.tsx";
import { TextField } from "../../genericComponents/textField.tsx";

type CredentialsField = keyof Credentials;
type CredentialsResult = Awaited<ReturnType<(typeof credentialsSchema)["~standard"]["validate"]>>;
type CredentialsIssue = NonNullable<CredentialsResult["issues"]>[number];

const credentialsFields: readonly CredentialsField[] = ["email", "password"];

const validateCredentials = async (values: Credentials): Promise<CredentialsResult> => credentialsSchema["~standard"].validate(values);

const issueField = (issue: CredentialsIssue): PropertyKey | undefined => {
  const segment = issue.path?.[0];

  return typeof segment === "object" ? segment.key : segment;
};

const messageFor = (issues: readonly CredentialsIssue[], field: CredentialsField): string | undefined =>
  issues.find((issue) => issueField(issue) === field)?.message;

const errorText = (errors: readonly unknown[]): string | undefined => errors.find((error): error is string => typeof error === "string");

type CredentialsFormProps = Readonly<{
  submitLabel: string;
  passwordAutoComplete: "current-password" | "new-password";
  error: string | undefined;
  onSubmit: (credentials: Credentials) => void;
}>;

export const CredentialsForm = ({ submitLabel, passwordAutoComplete, error, onSubmit }: CredentialsFormProps): JSX.Element => {
  const fieldIds: Readonly<Record<CredentialsField, string>> = { email: useId(), password: useId() };
  const errorId = useId();
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: {
      onSubmitAsync: async ({ value }) => {
        const { issues } = await validateCredentials(value);

        return issues === undefined ? undefined : { fields: { email: messageFor(issues, "email"), password: messageFor(issues, "password") } };
      },
    },
    onSubmit: async ({ value }) => {
      const result = await validateCredentials(value);

      if (result.issues === undefined) {
        onSubmit(result.value);
      }
    },
    onSubmitInvalid: ({ formApi }) => {
      const firstInvalid = credentialsFields.find((field) => (formApi.getFieldMeta(field)?.errors.length ?? 0) > 0);

      if (firstInvalid !== undefined) {
        document.getElementById(fieldIds[firstInvalid])?.focus();
      }
    },
  });

  return (
    <form
      className="mt-10 flex flex-col gap-3"
      noValidate
      aria-describedby={error === undefined ? undefined : errorId}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="email">
        {(field) => (
          <TextField
            id={fieldIds.email}
            name={field.name}
            label="Email"
            placeholder="Email"
            type="email"
            autoComplete="email"
            value={field.state.value}
            error={errorText(field.state.meta.errors)}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <TextField
            id={fieldIds.password}
            name={field.name}
            label="Password"
            placeholder="Password"
            type="password"
            autoComplete={passwordAutoComplete}
            value={field.state.value}
            error={errorText(field.state.meta.errors)}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      {error === undefined ? undefined : (
        <p id={errorId} role="alert" className="px-5 text-sm text-danger">
          {error}
        </p>
      )}
      <PillSubmitButton label={submitLabel} />
    </form>
  );
};
