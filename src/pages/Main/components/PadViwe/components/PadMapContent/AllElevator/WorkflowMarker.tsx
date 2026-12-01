import { Elevator_Workflow_Stage } from "@/types/peripheral";
import { FC } from "react";
import { useTranslation } from "react-i18next";
import styled, { keyframes } from "styled-components";

const ORANGE = "#fa8c16";

// 現場的電腦效能有限,動畫只用 transform / opacity
const ripple = keyframes`
  0% { transform: scale(1); opacity: 0.9; }
  100% { transform: scale(1.9); opacity: 0; }
`;

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
`;

// 圖示外圈往外擴散的波紋,放在跟圖示同一個容器裡,跟著一起縮放旋轉
export const WorkflowRipple = styled.span`
  position: absolute;
  top: 0;
  left: 0;
  width: 24px;
  height: 24px;
  border: 2px solid ${ORANGE};
  border-radius: 6px;
  pointer-events: none;
  animation: ${ripple} 1.4s ease-out infinite;
`;

// 文字標籤放在旋轉的容器外面,點位轉了角度字還是正的
const Label = styled.div`
  position: absolute;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 10px;
  background: ${ORANGE};
  color: #1f1f1f;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  white-space: nowrap;
  pointer-events: none;
  transform: translate(-50%, -100%);
  z-index: 300001;

  &::before {
    content: "";
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    animation: ${blink} 1s ease-in-out infinite;
  }

  &::after {
    content: "";
    position: absolute;
    top: 100%;
    left: 50%;
    margin-left: -4px;
    border: 4px solid transparent;
    border-top-color: ${ORANGE};
  }
`;

export const workflowStageKey = {
  SCANNING: "elevator.workflow_scanning",
  WAITING_IDENTIFY: "elevator.workflow_waiting_identify",
} as const;

export const WorkflowLabel: FC<{
  stage: Elevator_Workflow_Stage;
  left: number;
  top: number;
}> = ({ stage, left, top }) => {
  const { t } = useTranslation();

  return (
    <Label role="status" style={{ left, top }}>
      {t(workflowStageKey[stage])}
    </Label>
  );
};
