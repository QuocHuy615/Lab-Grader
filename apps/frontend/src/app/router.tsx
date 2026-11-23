import { createBrowserRouter } from "react-router-dom";
import { App } from "./App";
import { HomePage } from "./HomePage";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { ClassesPage } from "../features/classes/pages/ClassesPage";
import { LabsPage } from "../features/labs/pages/LabsPage";
import { SubmissionsPage } from "../features/submissions/pages/SubmissionsPage";
import { ReviewsPage } from "../features/reviews/pages/ReviewsPage";
import { FeaturePage } from "../components/FeaturePage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "classes", element: <ClassesPage /> },
      { path: "labs", element: <LabsPage /> },
      { path: "submissions", element: <SubmissionsPage /> },
      { path: "reviews", element: <ReviewsPage /> },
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
