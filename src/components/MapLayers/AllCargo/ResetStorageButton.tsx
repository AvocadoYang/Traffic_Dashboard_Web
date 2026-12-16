import { FC } from "react";
import { Alert, Button, message, Popconfirm } from "antd";
import { UndoOutlined } from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import client from "@/api/axiosClient";
import useCargoInfo from "@/sockets/useCargoInfo";
import { usePermission } from "@/utils/permissions";
import { ErrorResponse } from "@/utils/globalType";
import { errorHandler } from "@/utils/utils";

type Refused = { reason?: string; missionIds?: string[]; amrId?: string };

/** 儲位某一層復歸: 清貨、預約、佔用。任務還在用或車停在上面時後端會拒絕 (409) */
const ResetStorageButton: FC<{ locationId: string; level: number }> = ({
  locationId,
  level,
}) => {
  const { t } = useTranslation();
  const can = usePermission();
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();
  // 開視窗時的快照不會更新, 預約狀態看即時的
  const layer = useCargoInfo()?.[locationId]?.layer?.[level];

  const reset = useMutation({
    mutationFn: () =>
      client.post("api/setting/reset-storage", { locationId, level }),
    onSuccess: () => {
      void messageApi.success(t("shelf.reset_storage.success"));
      void queryClient.invalidateQueries({ queryKey: ["shelf"] });
    },
    onError: (e: ErrorResponse) => {
      const data = e.response?.data as Refused | undefined;
      if (data?.reason === "MISSION") {
        void messageApi.error(
          t("shelf.reset_storage.used_by_mission", {
            missions: data.missionIds?.join(", "),
          }),
          6,
        );
        return;
      }
      if (data?.reason === "AMR") {
        void messageApi.error(
          t("shelf.reset_storage.amr_on_it", { amr: data.amrId }),
          6,
        );
        return;
      }
      errorHandler(e, messageApi);
    },
  });

  if (!can("cargo.edit")) return null;

  return (
    <div style={{ margin: "12px 0" }}>
      {contextHolder}
      {layer?.booker ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 8 }}
          title={t("shelf.reset_storage.booked_by", { booker: layer.booker })}
        />
      ) : null}
      <Popconfirm
        title={t("shelf.reset_storage.confirm_title", {
          name: `${locationId} / ${level + 1}`,
        })}
        description={t("shelf.reset_storage.confirm_desc")}
        okText={t("shelf.reset_storage.button")}
        okButtonProps={{ danger: true }}
        onConfirm={() => reset.mutate()}
      >
        <Button danger icon={<UndoOutlined />} loading={reset.isPending}>
          {t("shelf.reset_storage.button")}
        </Button>
      </Popconfirm>
    </div>
  );
};

export default ResetStorageButton;
