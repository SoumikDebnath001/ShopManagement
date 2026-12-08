import type { Metadata } from "next";
import LoginForm from "@/components/LoginForm";

export const metadata: Metadata = { title: "Employee login · Shop Management" };

export default function EmployeeLoginPage() {
  return <LoginForm role="employee" />;
}
