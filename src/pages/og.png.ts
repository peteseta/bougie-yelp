import type { APIRoute } from "astro";
import { renderMenuPreview } from "../og/menu";

export const GET: APIRoute = () => renderMenuPreview();
