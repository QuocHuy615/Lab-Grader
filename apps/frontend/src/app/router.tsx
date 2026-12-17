import { createBrowserRouter } from "react-router-dom";
import { App } from "./App";
import { HomePage } from "./HomePage";
import { LoginPage } from "../features/auth/pages/LoginPage";
import {
  ClassesPage,
  ClassDetailPage,
} from "../features/classes/pages/ClassesPage";
import { LabsPage } from "../features/labs/pages/LabsPage";
import { LabCatalogPage } from "../features/labs/pages/LabCatalogPage";
import { LabDetailPage } from "../features/labs/pages/LabDetailPage";
import { SubmissionHistoryPage } from "../features/submissions/pages/SubmissionHistoryPage";
import {
  LabReviewQueuePage,
  ReviewDetailPage,
  ReviewsPage,
} from "../features/reviews/pages/ReviewsPage";
import { FeaturePage } from "../components/FeaturePage";
import {
  AdminClassesPage,
  AdminClassTasPage,
} from "../features/classes/pages/AdminClassesPage";
import { AdminUsersPage } from "../features/users/pages/AdminUsersPage";
import { ProfilePage } from "../features/profile/ProfilePage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/submissions",
    lazy: async () => ({
      Component: (await import("../features/submissions/pages/SubmissionsPage"))
        .SubmissionsPage,
    }),
    HydrateFallback: () => <main role="status">Đang tải trang nộp bài…</main>,
  },
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "profile", element: <ProfilePage /> },
      {
        handle: "sidebar",
        children: [
          { path: "admin/classes", element: <AdminClassesPage /> },
          { path: "admin/classes/:classId", element: <AdminClassTasPage /> },
          { path: "classes", element: <ClassesPage /> },
          { path: "classes/:classId", element: <ClassDetailPage /> },
          { path: "labs", element: <LabCatalogPage /> },
          { path: "labs/new", element: <LabsPage /> },
          { path: "labs/:labId", element: <LabDetailPage /> },
        ],
      },
      { path: "admin/users", element: <AdminUsersPage /> },
      { path: "submissions/history", element: <SubmissionHistoryPage /> },
      { path: "reviews", element: <ReviewsPage /> },
      { path: "reviews/:labId", element: <LabReviewQueuePage /> },
      { path: "reviews/:labId/:reviewId", element: <ReviewDetailPage /> },
      {
        path: "*",
        element: (
          <FeaturePage
            title="Không tìm thấy trang"
            description="Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển."
          />
        ),
      },
    ],
  },
]);
