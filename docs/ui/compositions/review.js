import { reviewSave } from "../review-save.mjs";
import { openOffice } from "../../../src/office/composition.js";
openOffice(
  reviewSave(
    30,
    new URLSearchParams(location.search).get("save") !== "untended",
  ),
);
