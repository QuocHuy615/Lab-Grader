export const STALE_TIME = 30_000;
export const GC_TIME = 5 * 60_000;

export const API_ROUTE = {
  AUTH: {
    LOGIN: { API: "/auth/login", API_KEY: "auth-login" },
    LOGOUT: { API: "/auth/logout", API_KEY: "auth-logout" },
    ME: { API: "/auth/me", API_KEY: "auth-me" },
    REFRESH: { API: "/auth/refresh-token", API_KEY: "auth-refresh-token" },
  },
  CLASSES: {
    LIST: { API: "/classes", API_KEY: "classes-list" },
    DETAIL: { API: "/classes", API_KEY: "classes-detail" },
    STUDENTS: { API: "/students", API_KEY: "class-students" },
  },
  ADMIN: {
    CLASSES: { API: "/admin/classes", API_KEY: "admin-classes-list" },
    CLASS_DETAIL: { API: "/admin/classes", API_KEY: "admin-class-detail" },
    CLASS_TAS: { API: "/tas", API_KEY: "admin-class-tas" },
    USERS: { API: "/admin/users", API_KEY: "admin-users-list" },
    USER_LOCK: { API: "/lock", API_KEY: "admin-user-lock" },
  },
  LABS: {
    LIST: { API: "/labs", API_KEY: "labs-list" },
    DETAIL: { API: "/labs", API_KEY: "labs-detail" },
    CREATE: { API: "/labs", API_KEY: "labs-create" },
  },
  SUBMISSIONS: {
    CREATE: { API: "/submissions", API_KEY: "submissions-create" },
    DETAIL: { API: "/submissions", API_KEY: "submissions-detail" },
    LIST: { API: "/submissions", API_KEY: "submissions-list" },
  },
  APPEALS: {
    RESOURCE: "/appeals",
    HISTORY: { API: "/history", API_KEY: "appeals-history" },
    LIST: { API_KEY: "appeals-lab-list" },
    DECISION: "/decision",
  },
  REVIEWS: {
    QUEUE: { API: "/review-queue", API_KEY: "reviews-queue" },
    LIST: { API: "/reviews", API_KEY: "reviews-list" },
    DETAIL: { API: "/reviews", API_KEY: "reviews-detail" },
    DECISION: { API: "/decisions", API_KEY: "reviews-decision" },
    PUBLISH: { API: "/publish", API_KEY: "reviews-publish" },
  },
} as const;
