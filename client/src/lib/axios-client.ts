import { CustomError } from "./api-error";
import { clearAppQueryCache } from "./query-client";
import axios from "axios";

const baseURL = import.meta.env.VITE_API_BASE_URL;

const options = {
  baseURL,
  withCredentials: true,
  timeout: 15000,
};

const API = axios.create(options);

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: unknown) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

API.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error?.config;
    const response = error?.response;

    if (response?.status === 401 && !originalRequest?._retry) {
      const isAuthUrl =
        originalRequest?.url?.includes("/auth/login") ||
        originalRequest?.url?.includes("/auth/register") ||
        originalRequest?.url?.includes("/auth/refresh");

      if (!isAuthUrl) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then(() => {
              originalRequest._retry = true;
              return API(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          const refreshUrl = baseURL ? `${baseURL}/auth/refresh` : "/api/auth/refresh";
          await axios.post(
            refreshUrl,
            {},
            { withCredentials: true, timeout: 15000 }
          );
          processQueue(null);
          return API(originalRequest);
        } catch (refreshError) {
          processQueue(refreshError);

          // Prevent infinite reload loop: only redirect and clear cache if not already on an auth/public page
          const pathname = window.location.pathname;
          const isAuthPage =
            pathname === "/" ||
            pathname === "/landing" ||
            pathname.startsWith("/sign-in") ||
            pathname.startsWith("/login") ||
            pathname.startsWith("/sign-up") ||
            pathname.startsWith("/google/oauth");

          if (!isAuthPage) {
            clearAppQueryCache();
            window.location.href = "/sign-in";
          }

          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }
    }

    const customError: CustomError = {
      ...error,
      errorCode: response?.data?.errorCode || "UNKNOWN_ERROR",
    };

    return Promise.reject(customError);
  }
);

export default API;
