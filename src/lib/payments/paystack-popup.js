let loading;

// Paystack's supported InlineJS flow resumes the transaction created by our backend.
// https://paystack.com/docs/developer-tools/inlinejs/#resume-transaction
export function loadPaystack() {
  if (window.PaystackPop) return Promise.resolve(window.PaystackPop);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      loading = null;
      reject(new Error("Paystack could not open here. Try again or open the checkout page."));
    };
    const timeout = window.setTimeout(fail, 15000);
    script.src = "https://js.paystack.co/v2/inline.js";
    script.async = true;
    script.onload = () => {
      if (!window.PaystackPop) return fail();
      window.clearTimeout(timeout);
      resolve(window.PaystackPop);
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}
