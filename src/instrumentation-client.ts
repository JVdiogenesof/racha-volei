import { reportError } from "@/lib/reportError";

window.addEventListener("error", (event) => reportError("erro", event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => reportError("promessa", event.reason));
