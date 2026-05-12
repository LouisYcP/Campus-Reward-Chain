import type { PendingRegistration, RegisterPayload } from "../../../lib/types";

export type RegisterFormState = Omit<RegisterPayload, "ticket">;

export const emptyRegisterForm: RegisterFormState = {
  role: "student",
  name: "",
  email: "",
  phone: "",
  companyName: ""
};

export function createRegisterForm(profile?: PendingRegistration["profile"]): RegisterFormState {
  return {
    ...emptyRegisterForm,
    name: profile?.name || "",
    email: profile?.email || ""
  };
}
