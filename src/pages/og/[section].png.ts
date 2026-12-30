import { SECTIONS, type SectionId } from "@data/sections";
import type { APIRoute, GetStaticPaths } from "astro";
import { renderMenuPreview } from "../../og/menu";

export const getStaticPaths = (() =>
  SECTIONS.map(({ id }) => ({
    params: { section: id },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  renderMenuPreview(params.section as SectionId);
