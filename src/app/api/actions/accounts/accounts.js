import axios from 'axios';
import apiUrl from "../../utils/apiUtils/apiUrl";
import { authHeaders } from '../../../api/utils/headers/headers';

export async function GetOrganization(externalId, requestOptions) {
  const config = await authHeaders();
  return axios.get(`${apiUrl.GET_ACCOUNTS}/${encodeURIComponent(externalId)}`, { ...config, ...requestOptions });
}

export async function UpdateOrganizationPhone(externalId, phoneNumber) {
  const config = await authHeaders();
  return axios.patch(
    `${apiUrl.GET_ACCOUNTS}/${encodeURIComponent(externalId)}`,
    { phone_number: phoneNumber.trim() },
    config
  );
}

export async function UpdateOrganizationNotificationEmail(externalId, notificationEmail) {
  const config = await authHeaders();
  return axios.patch(
    `${apiUrl.GET_ACCOUNTS}/${encodeURIComponent(externalId)}/notification-email`,
    { notification_email: notificationEmail.trim() },
    config
  );
}

export async function GetAccounts() {
    const accountsUrl = `${apiUrl.GET_ACCOUNTS}`;
  
    try {
      const config = await authHeaders();
  
      const res = await axios.get(accountsUrl, config);
  
      if (res.data && res.status === 200) {
        console.log("THE RESPONSE IS !!!!!!!", res);
      }
  
      return res;
    } catch (error) {
      if (error.response) {
        return {
          errors: {
            _error: 'The contacts could not be returned.',
          },
        };
      }
      return {
        errors: {
          _error: 'Network error. Please try again.',
        },
      };
    }
  }

  export async function createAccount(formValues) {
    
    const createAccountUrl = `${apiUrl.GET_ACCOUNTS}`;

    try {
    const config = await authHeaders();
  
    return axios
      .post(createAccountUrl, formValues.newAccount, config)
      .then((res) => {
      
        if (res.data && res.status === 200) {

            console.log("THE RESPONSE IS !!!!!!!",res)
          
        }
        return res;
      })
    } catch (error) {
      if (error.response) {
        return {
          errors: {
            _error: 'The contacts could not be returned.',
          },
        };
      }
      return {
        errors: {
          _error: 'Network error. Please try again.',
        },
      };
    }
  }
