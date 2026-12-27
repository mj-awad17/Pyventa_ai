import { matchPath, useLocation } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";

const ROUTE_PATTERNS = [
  "/",
  "/create",
  "/notebook/:id/processing",
  "/notebook/:id",
  "/login",
  "/signup",
  "/my-notebooks",
];

export default function WebAnalytics() {
  const { pathname } = useLocation();
  const route = ROUTE_PATTERNS.find((pattern) => matchPath({ path: pattern, end: true }, pathname)) ?? "/*";
  return <Analytics route={route} path={pathname} />;
}
