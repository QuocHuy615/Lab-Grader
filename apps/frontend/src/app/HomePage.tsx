import { Link } from "react-router-dom";
import { useAuth } from "../features/auth/AuthProvider";

const workflowSteps = [
  {
    step: "01",
    title: "Cấu hình Bài lab & Ràng buộc",
    actor: "Trợ giảng (TA)",
    desc: "Đặt đề bài, bộ test ẩn, giới hạn CPU/RAM và các luật cấm thư viện (như `std::sort`, đệ quy).",
    badge: "Input",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
    ),
  },
  {
    step: "02",
    title: "Nộp mã nguồn C++17",
    actor: "Sinh viên",
    desc: "Nộp file .cpp vào lớp học. Mã nguồn được mã hóa an toàn, loại bỏ định danh trước khi xử lý.",
    badge: "Nộp bài",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
      </svg>
    ),
  },
  {
    step: "03",
    title: "Chấm tự động Sandbox",
    actor: "Docker Engine",
    desc: "Biên dịch g++12 -O2 trong container cô lập (không mạng, RAM 256MB, CPU 1s), chạy toàn bộ test case.",
    badge: "Sandbox",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
        <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
        <line x1="6" y1="6" x2="6.01" y2="6" />
        <line x1="6" y1="18" x2="6.01" y2="18" />
      </svg>
    ),
  },
  {
    step: "04",
    title: "AI Soát & TA Duyệt điểm",
    actor: "Gemini + TA",
    desc: "AI phân tích vi phạm thuật toán. Trợ giảng đối chiếu bằng chứng với code gốc trước khi xuất điểm.",
    badge: "Phê duyệt",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    ),
  },
];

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
      {/* Hero section */}
      <header className="page-header home-hero">
        <div className="hero-eyebrow-wrapper">
          <span className="badge-pill">CSC13114 • Web Nâng Cao</span>
          <span className="badge-version">Phiên bản PA3</span>
        </div>
        <h1 className="hero-title">
          Hệ thống Quản lý & Chấm Thực hành C++
          <span className="highlight-text"> Tự động & Chuẩn xác.</span>
        </h1>
        <p className="hero-description">
          Kết hợp sức mạnh biên dịch của <strong>Docker Sandbox</strong> cô lập
          an toàn, phân tích ràng buộc thuật toán thông minh qua{" "}
          <strong>Gemini AI</strong>, và quyền kiểm soát tối thượng của{" "}
          <strong>Trợ giảng (TA)</strong> trước khi công bố điểm.
        </p>

        <div className="hero-actions">
          {session ? (
            session.user.role === "ta" ? (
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
              <Link to="/submissions" className="btn btn-primary btn-lg">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="16 18 22 12 16 6" />
                  <polyline points="8 6 2 12 8 18" />
                </svg>
                <span>Nộp bài C++ ngay</span>
              </Link>
            )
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

          <Link to="/classes" className="btn btn-outline btn-lg">
            <span>Khám phá lớp học</span>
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

      {/* Real-time System Metrics */}
      <section className="live-status-bar">
        <div className="status-item">
          <span className="pulse-dot green" />
          <div className="status-text">
            <strong>Docker Judge Sandbox</strong>
            <span>g++12 • -std=c++17 -O2</span>
          </div>
        </div>

        <div className="status-item">
          <span className="pulse-dot blue" />
          <div className="status-text">
            <strong>Ràng buộc Thuật toán</strong>
            <span>Hard Rules (AST) + AI Gemini</span>
          </div>
        </div>

        <div className="status-item">
          <span className="pulse-dot amber" />
          <div className="status-text">
            <strong>Cơ sở dữ liệu</strong>
            <span>PostgreSQL 17 Transactional</span>
          </div>
        </div>

        <div className="status-item">
          <span className="pulse-dot purple" />
          <div className="status-text">
            <strong>Bảo mật Hộp cát</strong>
            <span>Non-Root • No Network • 256MB</span>
          </div>
        </div>
      </section>

      {/* Workflow Stepper */}
      <section className="workflow-section">
        <div className="section-header">
          <span className="eyebrow">QUY TRÌNH HOẠT ĐỘNG KHÉP KÍN</span>
          <h2>4 Bước từ Đề bài đến Điểm số</h2>
          <p>
            Mỗi bài nộp đều trải qua chu trình kiểm thử và soát xét đa tầng
            trước khi ghi nhận kết quả
          </p>
        </div>

        <div className="workflow-grid">
          {workflowSteps.map((s, idx) => (
            <div key={s.step} className="workflow-card">
              <div className="step-top">
                <span className="step-num">{s.step}</span>
                <span className="step-badge-actor">{s.actor}</span>
              </div>
              <div className="step-icon-wrap">{s.icon}</div>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
              {idx < workflowSteps.length - 1 && (
                <span className="step-connector" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Feature Navigation Cards */}
      <section className="feature-grid-section">
        <div className="section-header">
          <span className="eyebrow">PHÂN HỆ CHỨC NĂNG</span>
          <h2>Các tính năng cốt lõi</h2>
          <p>Truy cập trực tiếp vào các cổng làm việc theo vai trò của bạn</p>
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

      {/* Test Accounts Quick Reference */}
      <section className="demo-reference-card">
        <div className="demo-card-header">
          <div className="demo-badge">TÀI KHOẢN MẪU KIỂM THỬ</div>
          <h3>Thông tin đăng nhập tài khoản có sẵn trong hệ thống</h3>
          <p>
            Bạn có thể sử dụng các tài khoản sau tại trang Đăng nhập để trải
            nghiệm đầy đủ quyền hạn các vai trò:
          </p>
        </div>

        <div className="demo-accounts-grid">
          <div className="account-card">
            <span className="acc-role role-ta">Trợ giảng 1 (TA)</span>
            <span className="acc-email font-mono">ta1@leetkob.test</span>
            <span className="acc-scope">
              Phụ trách: <strong>class-pa3-a</strong>
            </span>
            <span className="acc-desc">
              Quyền: Tạo lab, cấu hình test, duyệt hàng chờ.
            </span>
          </div>

          <div className="account-card">
            <span className="acc-role role-ta">Trợ giảng 2 (TA)</span>
            <span className="acc-email font-mono">ta2@leetkob.test</span>
            <span className="acc-scope">
              Phụ trách: <strong>class-pa3-b</strong>
            </span>
            <span className="acc-desc">
              Quyền: Tạo lab, cấu hình test, duyệt hàng chờ.
            </span>
          </div>

          <div className="account-card">
            <span className="acc-role role-student">Sinh viên 1</span>
            <span className="acc-email font-mono">student1@leetkob.test</span>
            <span className="acc-scope">
              Học lớp: <strong>class-pa3-a</strong>
            </span>
            <span className="acc-desc">
              Quyền: Nộp code C++, tra cứu trạng thái bài nộp.
            </span>
          </div>

          <div className="account-card">
            <span className="acc-role role-admin">Quản trị viên</span>
            <span className="acc-email font-mono">admin@leetkob.test</span>
            <span className="acc-scope">Toàn quyền hệ thống</span>
            <span className="acc-desc">
              Quyền: Tạo lớp, phân công TA, xem toàn bộ dữ liệu.
            </span>
          </div>
        </div>

        <div className="demo-card-footer">
          <Link to="/login" className="btn btn-outline btn-sm">
            Đến trang đăng nhập thử nghiệm ngay →
          </Link>
        </div>
      </section>
    </div>
  );
}
