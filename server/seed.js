// Creates a demo project on first start so the studio isn't empty.
// The pages link to each other (sidebar menu, buttons), so clicking around the preview works.

import * as store from "./store.js";
import { templateData } from "../shared/templates.js";

const c = (type, props = {}) => ({ type, props });

function dashboard(p) {
  return {
    root: { props: { title: "營運儀表板" } },
    content: [
      c("PageHeader", {
        breadcrumb: "首頁 / 儀表板",
        title: "營運儀表板",
        subtitle: "2026 年 12 月",
        actions: [c("Button", { text: "匯出報表", icon: "DownloadOutlined", color: "default", variant: "outlined" }), c("Button", { text: "新增訂單", icon: "PlusOutlined", linkTo: p.orders })],
      }),
      c("Grid", {
        columns: 4,
        items: [
          c("Statistic", { title: "本月營收", value: "1,280,930", prefix: "$", trend: "up", icon: "DollarOutlined" }),
          c("Statistic", { title: "訂單數", value: "3,421", trend: "up", icon: "ShoppingCartOutlined" }),
          c("Statistic", { title: "退貨率", value: "2.3", suffix: "%", trend: "down", icon: "ReloadOutlined" }),
          c("Statistic", { title: "活躍用戶", value: "18,204", icon: "TeamOutlined" }),
        ],
      }),
      c("Columns", {
        ratio: "2:1",
        col1: [c("Card", { title: "每月營收", icon: "BarChartOutlined", content: [c("MiniBarChart", { title: "", data: "7月,32\n8月,45\n9月,38\n10月,52\n11月,61\n12月,58", height: 200 })] })],
        col2: [
          c("Card", {
            title: "目標達成",
            icon: "TrophyOutlined",
            content: [
              c("Progress", { percent: 78, type: "dashboard" }),
              c("Text", { text: "本季營收目標 $4,000,000", type: "secondary", align: "center" }),
            ],
          }),
        ],
      }),
      c("Card", {
        title: "最新訂單",
        extra: "查看全部",
        content: [c("Table", { csv: '訂單編號,客戶,金額,狀態\nA-1001,王小明,"$1,200",已付款\nA-1002,陳美玲,$860,待出貨\nA-1003,林大華,"$2,450",已完成\nA-1004,張志豪,$390,已取消', rowLink: p.orderDetail, actions: "查看", size: "small" })],
      }),
    ],
  };
}

function orders(p) {
  return {
    root: { props: { title: "訂單管理" } },
    content: [
      c("PageHeader", { breadcrumb: "首頁 / 訂單管理", title: "訂單管理", actions: [c("Button", { text: "新增訂單", icon: "PlusOutlined" })] }),
      c("Section", {
        padding: 16,
        content: [
          c("Form", {
            layout: "inline",
            fields: [
              c("Input", { label: "訂單編號", placeholder: "A-1001" }),
              c("Select", { label: "狀態", placeholder: "全部", options: "待付款\n已付款\n待出貨\n已完成\n已取消" }),
              c("DatePicker", { label: "建立日期", range: true }),
              c("Button", { text: "查詢", icon: "SearchOutlined" }),
            ],
          }),
        ],
      }),
      c("Section", {
        padding: 16,
        content: [
          c("Segmented", { options: "全部\n待付款\n待出貨\n已完成" }),
          c("Table", {
            csv: '訂單編號,客戶,金額,付款方式,狀態,建立時間\nA-1001,王小明|ming@example.com,"$1,200",信用卡,已付款,2026-12-01\nA-1002,陳美玲|meiling@example.com,$860,轉帳,待出貨,2026-12-02\nA-1003,林大華|dahua@example.com,"$2,450",信用卡,已完成,2026-12-02\nA-1004,張志豪|zhihao@example.com,$390,貨到付款,已取消,2026-12-03\nA-1005,李佳穎|jiaying@example.com,"$1,780",信用卡,待付款,2026-12-04',
            columns: [
              { title: "訂單編號", fixed: "left" },
              { title: "客戶", type: "user" },
              { title: "金額", sortable: true },
              { title: "付款方式", filterable: true },
              { title: "狀態", filterable: true },
              { title: "建立時間", sortable: true },
            ],
            rowLink: p.orderDetail,
            actions: "查看,出貨|已付款,取消訂單|待付款,刪除",
            selectable: true,
            batchActions: "批次出貨,匯出,刪除",
            pagination: true,
            total: 85,
          }),
        ],
      }),
    ],
  };
}

function users() {
  return {
    root: { props: { title: "使用者管理" } },
    content: [
      c("PageHeader", { breadcrumb: "首頁 / 使用者管理", title: "使用者管理", actions: [c("Search", { placeholder: "搜尋使用者", width: 220 }), c("Button", { text: "邀請成員", icon: "PlusOutlined" })] }),
      c("Columns", {
        ratio: "1:2",
        col1: [
          c("Card", {
            title: "個人資料",
            content: [
              c("Flex", { direction: "column", align: "center", items: [c("Avatar", { text: "王", size: 96 }), c("Heading", { text: "王小明", level: 4 }), c("Tag", { text: "管理員", color: "purple" })] }),
              c("Descriptions", { title: "", items: "Email:ming@example.com\n部門:產品部\n加入時間:2024-03-12", column: 1, bordered: false }),
            ],
          }),
        ],
        col2: [
          c("Card", {
            title: "團隊成員",
            content: [
              c("Tabs", {
                tabs: "成員列表\n活動紀錄",
                tab1: [c("List", { items: "王小明|產品經理 · 管理員\n陳美玲|UI 設計師 · 編輯者\n林大華|後端工程師 · 編輯者\n張志豪|業務 · 檢視者", actions: "編輯,移除" })],
                tab2: [c("Timeline", { items: "今天 10:30|陳美玲 更新了「註冊流程」\n昨天 16:05|王小明 邀請了 張志豪\n12/01|林大華 建立了「訂單管理」" })],
              }),
            ],
          }),
        ],
      }),
    ],
  };
}

function settings() {
  return {
    root: { props: { title: "設定" } },
    content: [
      c("PageHeader", { breadcrumb: "首頁 / 設定", title: "系統設定" }),
      c("Card", {
        title: "一般設定",
        content: [
          c("Form", {
            layout: "vertical",
            columns: 2,
            fields: [
              c("Input", { label: "公司名稱", placeholder: "Demo 股份有限公司" }),
              c("Select", { label: "時區", placeholder: "Asia/Taipei", options: "Asia/Taipei\nAsia/Tokyo\nUTC" }),
              c("ColorPicker", { label: "品牌主色", value: "#1677ff" }),
              c("Radio", { label: "語言", options: "繁體中文\nEnglish", value: "繁體中文", optionType: "button" }),
              c("Switch", { label: "Email 通知", checked: true }),
              c("Switch", { label: "雙重驗證", checked: false }),
            ],
          }),
          c("Flex", { justify: "flex-end", items: [c("Button", { text: "取消", color: "default", variant: "outlined" }), c("Button", { text: "儲存設定" })] }),
        ],
      }),
      c("Card", {
        title: "危險區域",
        content: [
          c("Alert", { title: "刪除組織後，所有資料都會永久移除。", type: "error" }),
          c("Flex", { items: [c("Button", { text: "刪除組織", color: "danger", variant: "outlined", icon: "DeleteOutlined" })] }),
        ],
      }),
    ],
  };
}

function signup(p) {
  return {
    root: { props: { title: "註冊", showShell: false, background: "#f0f5ff", padding: 48 } },
    content: [
      c("Columns", {
        ratio: "1:2:1",
        col2: [
          c("Card", {
            title: "建立帳號",
            icon: "UserOutlined",
            content: [
              c("Steps", { items: "填寫資料\n驗證信箱\n完成", current: 1, size: "small" }),
              c("Form", {
                fields: [
                  c("Input", { label: "姓名", placeholder: "請輸入姓名", required: true, prefixIcon: "UserOutlined" }),
                  c("Input", { label: "Email", placeholder: "name@example.com", required: true, prefixIcon: "MailOutlined" }),
                  c("Password", { label: "密碼" }),
                  c("Checkbox", { options: "我同意服務條款", checked: "" }),
                  c("Button", { text: "建立帳號", block: true, linkTo: p.dashboard }),
                ],
              }),
              c("Flex", { justify: "center", items: [c("Text", { text: "已經有帳號？", type: "secondary" }), c("Link", { text: "直接進入後台", linkTo: p.dashboard })] }),
            ],
          }),
        ],
      }),
    ],
  };
}

export function seedIfEmpty() {
  if (store.listProjects().length) return;
  const project = store.createProject({
    name: "範例專案",
    description: "內建的示範 prototype：側邊選單可以切換頁面，按鈕也能連到其他頁。可以隨意修改或刪除。",
    author: "system",
    shell: { appName: "Demo 後台", logoIcon: "RocketOutlined", layout: "side" },
  });
  const mk = (name, icon, addToMenu = true) => store.createPage(project.id, { name, author: "system", menuIcon: icon, addToMenu }).id;
  const p = {
    dashboard: mk("儀表板", "DashboardOutlined"),
    orders: mk("訂單管理", "ShoppingCartOutlined"),
    users: mk("使用者管理", "TeamOutlined"),
    settings: mk("設定", "SettingOutlined"),
    signup: mk("註冊流程", "", false),
    orderDetail: mk("訂單詳情", "", false),
  };
  const fill = (id, data) => store.savePage(project.id, id, { data, author: "system", summary: "範例內容" });
  fill(p.dashboard, dashboard(p));
  fill(p.orders, orders(p));
  fill(p.users, users(p));
  fill(p.settings, settings(p));
  fill(p.signup, signup(p));
  const detail = templateData("detail", "訂單 A-1001");
  detail.content[0].props.breadcrumb = "首頁 / 訂單管理 / 訂單 A-1001";
  detail.content[0].props.backTo = p.orders;
  fill(p.orderDetail, detail);
  console.log(`Seeded demo project ${project.id}`);
}
