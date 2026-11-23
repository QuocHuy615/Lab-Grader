import { Link } from "react-router-dom";
import { useAuth } from "../features/auth/AuthProvider";

const features = [
  {
    to: "/classes",
    title: "Lớp học & Phân công",
    text: "Quản lý danh sách lớp học và phân công trợ giảng (TA) phụ trách từng lớp.",
    icon: (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    tag: "Phân quyền",
  },
  {
    to: "/labs",
    title: "Quản lý Bài lab",
    text: "Thiết lập đề bài, bộ test riêng tư, giới hạn CPU/RAM và các ràng buộc trừ điểm rõ ràng.",
    icon: (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
        <path d="M6 6h10M6 10h10" />
      </svg>
    ),
    tag: "Tạo Lab",
  },
  {
    to: "/submissions",
    title: "Chấm Sandbox & Nộp bài",
    text: "Nộp mã nguồn C++17, chạy kiểm thử tự động trong môi trường sandbox cô lập an toàn.",
    icon: (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
      </svg>
    ),
    tag: "g++ -O2",
  },
  {
    to: "/reviews",
    title: "Hàng chờ TA Duyệt",
    text: "Xem xét báo cáo vi phạm ràng buộc và xác nhận khoản trừ trước khi chính thức công bố điểm.",
    icon: (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
    tag: "Quy trình TA",
  },
];

export function HomePage() {
  const { session } = useAuth();

  return (
    <div className="home-container">
      <header className="page-header home-hero">
        <div className="hero-eyebrow-wrapper">
          <span className="badge-pill">CSC13114 • Web Nâng Cao</span>
          <span className="badge-version">Phiên bản PA3</span>
        </div>
        <h1 className="hero-title">
          Quy trình quản lý & chấm bài lab C++
          <span className="highlight-text"> minh bạch, chuẩn xác.</span>
        </h1>
        <p className="hero-description">
          Hệ thống hỗ trợ trợ giảng thiết lập bài thực hành với các ràng buộc
          lập trình, chấm tự động trong sandbox bảo mật và soát duyệt thủ công
          trước khi xuất điểm.
        </p>

        <div className="hero-actions">
          {session ? (
            <Link to="/labs" className="btn btn-primary btn-lg">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Tạo bài lab mới</span>
            </Link>
          ) : (
            <Link to="/login" className="btn btn-primary btn-lg">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
              <span>Đăng nhập hệ thống</span>
            </Link>
          )}
          <Link to="/reviews" className="btn btn-outline btn-lg">
            <span>Hàng chờ duyệt điểm</span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </Link>
        </div>
      </header>

      <section className="notice-banner" aria-label="Trạng thái hệ thống">
        <div className="notice-icon">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </div>
        <div className="notice-content">
          <div className="notice-title">Khả năng hoạt động hiện tại (PA3)</div>
          <p>
            Trợ giảng (TA) có thể đăng nhập bảo mật và tạo bài lab với đầy đủ đề
            bài, ràng buộc trừ điểm, bộ test riêng tư và cấu hình tài nguyên
            thực thi trong các lớp được phân công.
          </p>
        </div>
      </section>

      <section className="feature-grid-section">
        <div className="section-header">
          <h2>Các phân hệ chính</h2>
          <p>
            Khám phá các chức năng được thiết kế cho quy trình quản lý bài tập
            lập trình
          </p>
        </div>
        <div className="feature-grid" aria-label="Các chức năng">
          {features.map((feature, index) => (
            <Link className="feature-card" key={feature.to} to={feature.to}>
              <div className="card-top">
                <div className="feature-icon-wrapper">{feature.icon}</div>
                <span className="feature-tag">{feature.tag}</span>
              </div>
              <span className="feature-number">0{index + 1}</span>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
              <div className="card-arrow">
                <span>Truy cập</span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="system-highlights">
        <div className="highlight-pill">
          <span className="dot active" />
          <span>PostgreSQL Transaction An Toàn</span>
        </div>
        <div className="highlight-pill">
          <span className="dot active" />
          <span>Khóa Tài Nguyên Chống Race Condition</span>
        </div>
        <div className="highlight-pill">
          <span className="dot active" />
          <span>Bộ Test Riêng Tư Không Lộ Response</span>
        </div>
        <div className="highlight-pill">
          <span className="dot active" />
          <span>Chuẩn Lỗi RFC 7807 Problem Details</span>
        </div>
      </section>
    </div>
  );
}
