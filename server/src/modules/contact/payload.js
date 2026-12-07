const INQUIRY_MESSAGE_LIMIT = 5000;

function normalizeInquiryContext(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const context = {};
  for (const field of ["productSlug", "categorySlug"]) {
    if (typeof value[field] === "string" && /^[a-z0-9-]{1,160}$/i.test(value[field])) context[field] = value[field];
  }
  if (typeof value.productModel === "string") context.productModel = value.productModel.replace(/[\r\n\x00-\x1f\x7f]/g, " ").slice(0, 300);
  if (typeof value.sourcePath === "string" && /^\/(en|zh)(?:\/(?:products|news|search|faq|purchasing|about)(?:\/[a-z0-9-]+)?)?(?:#[a-z0-9-]+)?$/i.test(value.sourcePath)) context.sourcePath = value.sourcePath.slice(0, 600);
  return context;
}

module.exports = { INQUIRY_MESSAGE_LIMIT, normalizeInquiryContext };
