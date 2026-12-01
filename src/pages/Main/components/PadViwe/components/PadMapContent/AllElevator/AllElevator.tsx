import useLoc, { LocWithoutArr } from "@/api/useLoc";
import useMap from "@/api/useMap";
import useElevatorSocket from "@/sockets/useElevatorSocket";
import { rosCoord2DisplayCoord } from "@/utils/utils";
import { FC } from "react";
import styled from "styled-components";
import Elevator from "./Elevator";
import { WorkflowLabel, WorkflowRipple } from "./WorkflowMarker";

const PointDiv = styled.div.attrs<{
  left: number;
  top: number;
  canrotate: string;
}>(({ left, top, canrotate }) => ({
  style: { left, top, canrotate },
}))<{
  left: number;
  top: number;
  canrotate: string;
}>`
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: ${(props) =>
    props.canrotate === "true" ? "#ebac5b" : "#1904be"};
  position: absolute;
  left: ${(p) => p.left}px;
  top: ${(p) => p.top}px;
  z-index: 300000;
  box-shadow: 0 0 4px rgba(13, 91, 236, 0.6);
  transform: translate(-50%, -50%);

  /* 底圖跟著深色主題變深時,深藍會看不到,換亮一點的藍 */
  [data-map-canvas="dark"] & {
    background: #7aa2ff;
  }

  &:hover {
    background: red;
    width: 5px;
    height: 5px;
  }
`;

const WrapperStation = styled.div.attrs<{
  left: number;
  top: number;
}>(({ left, top }) => ({
  style: { left, top },
}))<{
  left: number;
  top: number;
}>`
  position: absolute;
  width: 5px;
  height: 5px;
`;

const ContainerElevator = styled.div`
  position: relative;
  display: inline-block;
`;

const AllElevator: FC = () => {
  const { data } = useMap();
  const { data: locInfo } = useLoc(undefined);
  const eleSocket = useElevatorSocket();

  if (!data || !eleSocket) return [];
  return (
    <>
      {data.locations
        .filter(({ areaType }) => areaType === "ELEVATOR")
        .map((loc) => {
          const [displayX, displayY] = rosCoord2DisplayCoord({
            x: loc.x,
            y: loc.y,
            mapHeight: data?.mapHeight,
            mapOriginX: data?.mapOriginX,
            mapOriginY: data.mapOriginY,
            mapResolution: data.mapResolution,
          });

          const info = locInfo as LocWithoutArr[];

          const translateX = info?.find((i) => i.locationId === loc.locationId)
            ?.translateX as number;
          const translateY = info?.find((i) => i.locationId === loc.locationId)
            ?.translateY as number;
          const rotate = info?.find((i) => i.locationId === loc.locationId)
            ?.rotate as number;
          const LocScale = info?.find((i) => i.locationId === loc.locationId)
            ?.scale as number;

          const cargo = eleSocket[loc.locationId]?.cargo || [];
          const hasCargoSignal = eleSocket[loc.locationId]?.hasCargoSignal;
          const customName = eleSocket[loc.locationId]?.name || "";
          const isDisable = eleSocket[loc.locationId]?.disable;
          const isBook = eleSocket[loc.locationId]?.booker;
          const isManual = eleSocket[loc.locationId]?.isManualMode;
          const isRunning = eleSocket[loc.locationId]?.isRunning;
          const workflow = eleSocket[loc.locationId]?.elevatorWorkflow;
          return (
            <div
              draggable={false}
              key={loc.locationId}
              onDragStart={(event) => {
                event.preventDefault();
              }}
              style={{ borderRadius: "50%" }}
            >
              <PointDiv
                id={loc.locationId.toString()}
                canrotate={`${false}`}
                left={displayX}
                top={displayY}
                key={loc.locationId}
              ></PointDiv>
              <WrapperStation left={displayX} top={displayY}>
                <ContainerElevator
                  style={{
                    transform: `translate(${translateX}px, ${translateY}px) scale(${LocScale}) rotate(${rotate}deg)`,
                  }}
                >
                  <Elevator
                    locationId={loc.locationId}
                    hasCargo={cargo.length > 0}
                    hasCargoSignal={hasCargoSignal}
                    isDisable={isDisable}
                    isBook={isBook}
                    customName={customName}
                    isManual={isManual}
                    isRunning={isRunning}
                    workflow={workflow}
                  />
                  {workflow ? <WorkflowRipple /> : null}
                </ContainerElevator>
                {workflow ? (
                  // 圖示是 24px,中心在 (translate + 12),標籤貼在它上緣
                  <WorkflowLabel
                    stage={workflow}
                    left={(translateX || 0) + 12}
                    top={(translateY || 0) + 12 - 12 * (LocScale || 1) - 6}
                  />
                ) : null}
              </WrapperStation>
            </div>
          );
        })}
    </>
  );
};

export default AllElevator;
