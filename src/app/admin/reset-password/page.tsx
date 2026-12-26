import { redirect } from "next/navigation";
export default function ResetPassword() {
  redirect("/admin/login?notice=password");
}
