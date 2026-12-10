import { useState } from "react";
import { Input } from "antd";
import { UserOutlined } from "@ant-design/icons";
import { getAuthor, setAuthor } from "../lib/api";

/** "Your name" box — the name is recorded in each page version. */
export default function AuthorInput() {
  const [name, setName] = useState(getAuthor);
  return (
    <Input
      prefix={<UserOutlined />}
      placeholder="你的名字（記錄在版本歷史）"
      value={name}
      onChange={(e) => {
        setName(e.target.value);
        setAuthor(e.target.value.trim());
      }}
      style={{ width: 240 }}
    />
  );
}
