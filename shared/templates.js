// Starting points for new pages. Shared by the "new page" dialog and the MCP create_page tool.

const c = (type, props = {}) => ({ type, props });

export const TEMPLATES = {
  blank: {
    label: "空白頁",
    description: "從頭開始",
    data: (name) => ({ root: { props: { title: name } }, content: [] }),
  },
  list: {
    label: "列表頁",
    description: "篩選條件 + 表格 + 分頁",
    data: (name) => ({
      root: { props: { title: name } },
      content: [
        c("PageHeader", { breadcrumb: `首頁 / ${name}`, title: name, actions: [c("Button", { text: "新增", icon: "PlusOutlined" })] }),
        c("Section", {
          padding: 16,
          content: [
            c("Form", {
              layout: "inline",
              fields: [
                c("Input", { label: "關鍵字", placeholder: "名稱 / 編號" }),
                c("Select", { label: "狀態", placeholder: "全部", options: "啟用\n停用" }),
                c("DatePicker", { label: "建立日期", range: true }),
                c("Button", { text: "查詢", icon: "SearchOutlined" }),
                c("Button", { text: "重設", color: "default", variant: "outlined" }),
              ],
            }),
          ],
        }),
        c("Section", {
          padding: 16,
          content: [
            c("Table", {
              csv: "編號,名稱,負責人,狀態,建立日期\nN-001,項目一,王小明,啟用,2026-12-01\nN-002,項目二,陳美玲,啟用,2026-12-02\nN-003,項目三,林大華,停用,2026-12-03",
              columns: [{ title: "狀態", filterable: true }, { title: "建立日期", sortable: true }],
              actions: "查看,編輯,啟用|停用,停用|啟用,刪除",
              selectable: true,
              batchActions: "匯出,刪除",
              pagination: true,
              total: 48,
              emptyText: "還沒有任何資料",
              emptyAction: "新增第一筆",
            }),
          ],
        }),
      ],
    }),
  },
  form: {
    label: "表單頁",
    description: "分區塊的新增 / 編輯表單",
    data: (name) => ({
      root: { props: { title: name } },
      content: [
        c("PageHeader", { breadcrumb: `首頁 / ${name}`, title: name }),
        c("Card", {
          title: "基本資料",
          content: [
            c("Form", {
              columns: 2,
              fields: [
                c("Input", { label: "名稱", required: true }),
                c("Select", { label: "類別", options: "類別 A\n類別 B" }),
                c("DatePicker", { label: "開始日期" }),
                c("InputNumber", { label: "金額", prefix: "$" }),
              ],
            }),
            c("TextArea", { label: "說明" }),
          ],
        }),
        c("Card", { title: "附件", content: [c("Upload", { label: "" })] }),
        c("Flex", { justify: "flex-end", items: [c("Button", { text: "取消", color: "default", variant: "outlined" }), c("Button", { text: "送出" })] }),
      ],
    }),
  },
  detail: {
    label: "詳情頁",
    description: "資訊欄位 + 頁籤 + 紀錄",
    data: (name) => ({
      root: { props: { title: name } },
      content: [
        c("PageHeader", {
          breadcrumb: `首頁 / 列表 / ${name}`,
          title: name,
          subtitle: "編號 N-001",
          actions: [c("Button", { text: "編輯", icon: "EditOutlined", color: "default", variant: "outlined" }), c("Dropdown", { text: "更多" })],
        }),
        c("Card", { title: "基本資訊", content: [c("Descriptions", { title: "", items: "編號:N-001\n名稱:項目一\n負責人:王小明\n狀態:啟用\n建立日期:2026-12-01\n更新日期:2026-12-05", column: 3, bordered: false })] }),
        c("Card", {
          title: "",
          content: [
            c("Tabs", {
              tabs: "明細\n操作紀錄",
              tab1: [c("Table", { csv: "品項,數量,金額\n商品 A,2,$400\n商品 B,1,$800", actions: "", size: "small" })],
              tab2: [c("Timeline", {})],
            }),
          ],
        }),
      ],
    }),
  },
  dashboard: {
    label: "儀表板",
    description: "數據指標 + 圖表 + 最新資料",
    data: (name) => ({
      root: { props: { title: name } },
      content: [
        c("PageHeader", { title: name, subtitle: "資料更新至今天", actions: [c("Flex", { items: [c("Segmented", { options: "本週\n本月\n今年" })] })] }),
        c("Grid", {
          columns: 4,
          items: [
            c("Statistic", { title: "營收", value: "1,280,930", prefix: "$", trend: "up", icon: "DollarOutlined" }),
            c("Statistic", { title: "訂單", value: "3,421", trend: "up", icon: "ShoppingCartOutlined" }),
            c("Statistic", { title: "新會員", value: "512", trend: "down", icon: "TeamOutlined" }),
            c("Statistic", { title: "轉換率", value: "3.2", suffix: "%", icon: "LineChartOutlined" }),
          ],
        }),
        c("Columns", {
          ratio: "2:1",
          col1: [c("Card", { title: "趨勢", content: [c("MiniBarChart", { title: "" })] })],
          col2: [c("Card", { title: "目標達成", content: [c("Progress", { percent: 72, type: "dashboard" })] })],
        }),
        c("Card", { title: "最新資料", content: [c("Table", { actions: "查看", size: "small" })] }),
      ],
    }),
  },
  login: {
    label: "登入頁",
    description: "置中卡片，不顯示選單",
    data: () => ({
      root: { props: { title: "登入", showShell: false, background: "#f0f5ff", padding: 48 } },
      content: [
        c("Columns", {
          ratio: "1:2:1",
          col2: [
            c("Card", {
              title: "登入",
              icon: "LockOutlined",
              content: [
                c("Input", { label: "帳號", placeholder: "Email", prefixIcon: "UserOutlined" }),
                c("Password", { label: "密碼" }),
                c("Flex", { justify: "space-between", items: [c("Checkbox", { label: "", options: "記住我", checked: "" }), c("Link", { text: "忘記密碼？" })] }),
                c("Button", { text: "登入", block: true }),
              ],
            }),
          ],
        }),
      ],
    }),
  },
};

export const templateData = (key, name) => (TEMPLATES[key] || TEMPLATES.blank).data(name);
