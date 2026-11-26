import { Link } from "react-router-dom";
import {
  Sliders,
  Code2,
  Cpu,
  Sparkles,
  Users,
  BookOpen,
  Terminal,
  ShieldCheck,
  Plus,
  LogIn,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../features/auth/AuthProvider";
import logoUrl from "../assets/logo.png";
import bannerUrl from "../assets/banner.webp";

const workflowSteps = [
  {
    step: "01",
    title: "Cấu hình Bài lab & Ràng buộc",
    actor: "Trợ giảng",
    desc: "Đặt đề bài, bộ test ẩn, giới hạn CPU/RAM và các luật cấm thư viện (như `std::sort`, đệ quy).",
    badge: "Input",
    icon: <Sliders className="w-5 h-5 text-emerald-600" />,
  },
  {
    step: "02",
    title: "Nộp mã nguồn C++17",
    actor: "Sinh viên",
    desc: "Nộp file .cpp vào lớp học. Mã nguồn được mã hóa an toàn, loại bỏ định danh trước khi xử lý.",
    badge: "Nộp bài",
    icon: <Code2 className="w-5 h-5 text-emerald-600" />,
  },
  {
    step: "03",
    title: "Chấm tự động Sandbox",
    actor: "Docker Engine",
    desc: "Biên dịch g++12 -O2 trong container cô lập (không mạng, RAM 256MB, CPU 1s), chạy toàn bộ test case.",
    badge: "Sandbox",
    icon: <Cpu className="w-5 h-5 text-emerald-600" />,
  },
  {
    step: "04",
    title: "AI Soát & TA Duyệt điểm",
    actor: "Gemini + TA",
    desc: "AI phân tích vi phạm thuật toán. Trợ giảng đối chiếu bằng chứng với code gốc trước khi xuất điểm.",
    badge: "Phê duyệt",
    icon: <Sparkles className="w-5 h-5 text-emerald-600" />,
  },
];

const features = [
  {
    to: "/classes",
    title: "Lớp học & Phân công",
    text: "Quản lý danh sách lớp học và phân công trợ giảng phụ trách từng lớp.",
    icon: <Users className="w-5 h-5 text-emerald-600" />,
    tag: "Phân quyền",
  },
  {
    to: "/labs",
    title: "Quản lý Bài lab",
    text: "Thiết lập đề bài, bộ test riêng tư, giới hạn CPU/RAM và các ràng buộc trừ điểm rõ ràng.",
    icon: <BookOpen className="w-5 h-5 text-emerald-600" />,
    tag: "Tạo Lab",
  },
  {
    to: "/submissions",
    title: "Chấm Sandbox & Nộp bài",
    text: "Nộp mã nguồn C++17, chạy kiểm thử tự động trong môi trường sandbox cô lập an toàn.",
    icon: <Terminal className="w-5 h-5 text-emerald-600" />,
    tag: "g++ -O2",
  },
  {
    to: "/reviews",
    title: "Hàng chờ TA Duyệt",
    text: "Xem xét báo cáo vi phạm ràng buộc và xác nhận khoản trừ trước khi chính thức công bố điểm.",
    icon: <ShieldCheck className="w-5 h-5 text-emerald-600" />,
    tag: "Quy trình TA",
  },
];

export function HomePage() {
  const { session } = useAuth();

  return (
    <div className="home-container">
      {/* Overview Hero Graphic Banner */}
      <section
        className="overview-banner-container"
        aria-label="C++ Lab Grader Banner"
      >
        <Link
          to={session?.user.role === "ta" ? "/labs" : "/submissions"}
          className="overview-banner-link"
          title="Bắt đầu làm bài C++"
        >
          <img
            src={bannerUrl}
            alt="C++ Lab Grader - Hệ thống chấm bài C++ tự động - Nhanh chóng • Chính xác • Khách quan"
            className="overview-banner-img"
          />
        </Link>
      </section>

      {/* Quick Action Navigation Bar */}
      <div className="overview-actions-row">
        <div className="flex items-center gap-2.5">
          <img src={logoUrl} alt="LeeTKOB" className="w-5 h-5 object-contain" />
          <span className="badge-pill">CSC13114 • Web Nâng Cao</span>
          <span className="hidden md:inline text-xs text-slate-500 font-medium">
            Hệ thống phân tích ràng buộc AST & Chấm điểm Docker Sandbox
          </span>
        </div>

        <div className="overview-quick-links">
          {session ? (
            session.user.role === "ta" ? (
              <Link to="/labs" className="btn btn-primary btn-sm">
                <Plus className="w-4 h-4" />
                <span>Tạo bài lab mới</span>
              </Link>
            ) : (
              <Link to="/submissions" className="btn btn-primary btn-sm">
                <Code2 className="w-4 h-4" />
                <span>Nộp bài C++ ngay</span>
              </Link>
            )
          ) : (
            <Link to="/login" className="btn btn-primary btn-sm">
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập hệ thống</span>
            </Link>
          )}

          <Link to="/classes" className="btn btn-outline btn-sm">
            <span>Khám phá lớp học</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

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
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
