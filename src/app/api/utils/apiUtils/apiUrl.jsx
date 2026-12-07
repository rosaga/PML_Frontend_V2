const messagingBaseUrl = (
    process.env.NEXT_PUBLIC_ZOHARI_URL ||
    "https://messaging-peak-1048592730476.europe-west4.run.app"
).replace(/\/+$/, "");
const paymentBaseUrl = (
    process.env.NEXT_PUBLIC_BASE_URL ||
    "https://peakdata-1048592730476.europe-west4.run.app"
).replace(/\/+$/, "").replace(/\/api\/v2$/, "");

const apiUrl = {
    GET_ACCOUNTS: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/organization`,
    GET_CONTACTS: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/organization`,
    GET_BALANCE: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2`,
    SIGN_UP: `${process.env.NEXT_PUBLIC_BASE_URL}/public/register`,
    SIGN_IN: `${process.env.NEXT_PUBLIC_BASE_URL}/public/login`,
    REQUEST_LOGIN_OTP: `${process.env.NEXT_PUBLIC_BASE_URL}/public/login/otp/request`,
    VERIFY_LOGIN_OTP: `${process.env.NEXT_PUBLIC_BASE_URL}/public/login/otp/verify`,
    CHANGE_PASSWORD: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/user/password`,
    VERIFY_EMAIL: `${process.env.NEXT_PUBLIC_BASE_URL}/public/verify/email`,
    USERS: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/organization`,
    GET_All_Organizations: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/organization/list`,
    GET_All_SENDERIDs: `${messagingBaseUrl}/api/v1/service/list`,
    APPROVE_UNITS: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/admin/recharge`,
    resetPassword: `${process.env.NEXT_PUBLIC_BASE_URL}/public/passwordreset`,
    confirmPasswordReset: `${process.env.NEXT_PUBLIC_BASE_URL}/public/reset/otp`,
    getNotifiations: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/organization`,
    SMS_URL: `${messagingBaseUrl}/api/v2`,
    peakSMSAPP: `${messagingBaseUrl}/api/v1/application`,
    peakSMS: `${messagingBaseUrl}/api/v1`,

    LIST_APP_SERVICES: `${messagingBaseUrl}/api/v1/application`,
    MESSAGING_V2: `${messagingBaseUrl}/api/v2`,
    SEND_SMS: `${messagingBaseUrl}/api/v1/message`,
    LIST_MESSAGES: `${messagingBaseUrl}/api/v1/message`,
    MESSAGE_COUNTS: `${messagingBaseUrl}/api/v1`,
    BROADCAST_MESSAGE: `${messagingBaseUrl}/api/v2/message`,
    APPROVE_SMS_UNITS: `${messagingBaseUrl}/api/v2/admin/recharge/approve`,
    GET_AIRTIME: `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/organization`,
    REQUEST_OTP: `${process.env.NEXT_PUBLIC_BASE_URL}/public/request/otp`,
    MAKE_PAYMENT: `${paymentBaseUrl}/api/v2/payment`,
    SMS_MAKE_PAYMENT: `${messagingBaseUrl}/api/v2/payment`,
    SEND_SMS_TEST: `${process.env.NEXT_PUBLIC_TEST_BACKEND_URL}/api/v1/message`,
    BROADCAST_MESSAGE_TEST: `${process.env.NEXT_PUBLIC_TEST_BACKEND_URL}/api/v2/message`,


};

export default apiUrl;
