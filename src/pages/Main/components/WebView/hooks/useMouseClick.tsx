import { isShowLocationTooltip, mouseMoveSwitch, mousePosition } from "@/utils/siderGloble";
import { useAtom, useAtomValue } from "jotai";
import { RefObject, useEffect } from "react";
import { debounceTime, fromEvent, map, throttleTime } from "rxjs";

const useMouseClick = (
    mapWrapRef: RefObject<HTMLDivElement | null>,
) => {
     const [moveSwitch, setMouseMoveSwitch] = useAtom(mouseMoveSwitch);
       const showLocationToolTip = useAtomValue(isShowLocationTooltip);


     useEffect(() => {
        if(!mapWrapRef.current || !showLocationToolTip) return;
        const mouseClickEvent$ = fromEvent<MouseEvent>(mapWrapRef.current, "click").pipe((
            map(({ clientX, clientY}) => {
                return { clientX, clientY}
            })
        ));


        const sub$ = mouseClickEvent$.subscribe(({}) => {
            setMouseMoveSwitch((pre) => !pre);
        })

        return () => {
            sub$.unsubscribe();
        };
     },[
        mapWrapRef,
        moveSwitch,
        showLocationToolTip
     ])
};

export default useMouseClick;