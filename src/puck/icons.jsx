// Name → component map for the icons listed in shared/icons.js.
import {
  HomeOutlined, DashboardOutlined, AppstoreOutlined, UserOutlined, TeamOutlined, SettingOutlined,
  ShoppingCartOutlined, ShopOutlined, FileOutlined, FileTextOutlined, FolderOutlined, BarChartOutlined,
  PieChartOutlined, LineChartOutlined, TableOutlined, CalendarOutlined, MailOutlined, MessageOutlined,
  BellOutlined, SearchOutlined, PlusOutlined, EditOutlined, DeleteOutlined, DownloadOutlined,
  UploadOutlined, ExportOutlined, ImportOutlined, ReloadOutlined, FilterOutlined, CheckOutlined,
  CloseOutlined, CheckCircleOutlined, CloseCircleOutlined, ExclamationCircleOutlined, InfoCircleOutlined,
  QuestionCircleOutlined, WarningOutlined, StarOutlined, HeartOutlined, LikeOutlined, LockOutlined,
  UnlockOutlined, KeyOutlined, SafetyOutlined, LogoutOutlined, LoginOutlined, PhoneOutlined,
  EnvironmentOutlined, GlobalOutlined, LinkOutlined, CloudOutlined, DatabaseOutlined, ApiOutlined,
  CodeOutlined, BugOutlined, RocketOutlined, ThunderboltOutlined, GiftOutlined, DollarOutlined,
  CreditCardOutlined, WalletOutlined, BankOutlined, CarOutlined, TagOutlined, TagsOutlined,
  CameraOutlined, PictureOutlined, VideoCameraOutlined, ClockCircleOutlined, HistoryOutlined, EyeOutlined,
  ShareAltOutlined, MoreOutlined, MenuOutlined, ArrowLeftOutlined, ArrowRightOutlined, ArrowUpOutlined,
  ArrowDownOutlined, RightOutlined, LeftOutlined, DownOutlined, BookOutlined, ReadOutlined,
  ProjectOutlined, AuditOutlined, SolutionOutlined, CustomerServiceOutlined, NotificationOutlined,
  SendOutlined, PrinterOutlined, QrcodeOutlined, InboxOutlined, ToolOutlined, TrophyOutlined,
  FireOutlined, SmileOutlined, CommentOutlined, OrderedListOutlined, UnorderedListOutlined,
} from "@ant-design/icons";
import { ICON_NAMES } from "../../shared/icons.js";

export const ICONS = {
  HomeOutlined, DashboardOutlined, AppstoreOutlined, UserOutlined, TeamOutlined, SettingOutlined,
  ShoppingCartOutlined, ShopOutlined, FileOutlined, FileTextOutlined, FolderOutlined, BarChartOutlined,
  PieChartOutlined, LineChartOutlined, TableOutlined, CalendarOutlined, MailOutlined, MessageOutlined,
  BellOutlined, SearchOutlined, PlusOutlined, EditOutlined, DeleteOutlined, DownloadOutlined,
  UploadOutlined, ExportOutlined, ImportOutlined, ReloadOutlined, FilterOutlined, CheckOutlined,
  CloseOutlined, CheckCircleOutlined, CloseCircleOutlined, ExclamationCircleOutlined, InfoCircleOutlined,
  QuestionCircleOutlined, WarningOutlined, StarOutlined, HeartOutlined, LikeOutlined, LockOutlined,
  UnlockOutlined, KeyOutlined, SafetyOutlined, LogoutOutlined, LoginOutlined, PhoneOutlined,
  EnvironmentOutlined, GlobalOutlined, LinkOutlined, CloudOutlined, DatabaseOutlined, ApiOutlined,
  CodeOutlined, BugOutlined, RocketOutlined, ThunderboltOutlined, GiftOutlined, DollarOutlined,
  CreditCardOutlined, WalletOutlined, BankOutlined, CarOutlined, TagOutlined, TagsOutlined,
  CameraOutlined, PictureOutlined, VideoCameraOutlined, ClockCircleOutlined, HistoryOutlined, EyeOutlined,
  ShareAltOutlined, MoreOutlined, MenuOutlined, ArrowLeftOutlined, ArrowRightOutlined, ArrowUpOutlined,
  ArrowDownOutlined, RightOutlined, LeftOutlined, DownOutlined, BookOutlined, ReadOutlined,
  ProjectOutlined, AuditOutlined, SolutionOutlined, CustomerServiceOutlined, NotificationOutlined,
  SendOutlined, PrinterOutlined, QrcodeOutlined, InboxOutlined, ToolOutlined, TrophyOutlined,
  FireOutlined, SmileOutlined, CommentOutlined, OrderedListOutlined, UnorderedListOutlined,
};

const missing = ICON_NAMES.filter((n) => !ICONS[n]);
if (missing.length) console.error("Icons missing from src/puck/icons.jsx:", missing);

/** Render an icon by name; returns null for empty/unknown names. */
export function Icon({ name, ...rest }) {
  const C = name && ICONS[name];
  return C ? <C {...rest} /> : null;
}
