import { Link } from "react-router-dom";

export function FeaturePage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="feature-placeholder-container">
      <header className="page-header">
        <span className="eyebrow">LeeTKOB / Tính năng</span>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </header>

      <section className="placeholder-card">
        <div className="placeholder-illustration">
          <svg
            width="64"
            height="64"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
        </div>
        <h2>Chức năng đang được hoàn thiện</h2>
        <p>
          Phân hệ này đang trong giai đoạn kết nối dữ liệu nghiệp vụ theo tiến
          trình đồ án môn học. Vui lòng quay lại sau khi cập nhật phiên bản mới.
        </p>
        <div className="placeholder-actions">
          <Link to="/" className="btn btn-outline">
            ← Về trang tổng quan
          </Link>
          <Link to="/labs" className="btn btn-primary">
            Quản lý bài lab →
          </Link>
        </div>
      </section>
    </div>
  );
}
