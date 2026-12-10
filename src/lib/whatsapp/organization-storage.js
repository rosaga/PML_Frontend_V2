export const WHATSAPP_ORGANIZATION_KEY = "whatsapp-selected-organization-id";

const legacyKeys = new Set([
  "whatsapp-api-config",
  "whatsapp-organization-id",
  "whatsapp-organization-external-id",
  "whatsapp-display-phone-number",
]);
const legacyPrefixes = [
  "whatsapp-api-config-",
  "whatsapp-external-id-",
  "whatsapp-phone-",
  "inbox-conversations-v2-",
  "contact-names-",
  "tag-assignments-",
];

export function removeLegacyWhatsAppCaches(storage) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key && (legacyKeys.has(key) || legacyPrefixes.some((prefix) => key.startsWith(prefix)))) {
      storage.removeItem(key);
    }
  }
}
