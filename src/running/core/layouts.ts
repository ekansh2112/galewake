// Written by scripts/tune-running.ts. Each layout is known to have a clean route.
import type { Layout } from "./nights.ts";
import type { SeaId } from "./sea.ts";

export const LAYOUTS: Record<SeaId, readonly Layout[]> = {
  strait: [
    { sat: 10.8, shift: 1577, beat: 0, stops: [[1240, 220]] },
    { sat: 10.5, shift: 1045, beat: 0, stops: [[1180, 1290]] },
    { sat: 10.8, shift: 463, beat: 65, stops: [[1450, 250]] },
    { sat: 10.9, shift: 1532, beat: 162, stops: [[1080, 1220], [1580, 1290]] },
    { sat: 10.1, shift: 913, beat: 19, stops: [[1180, 220]] },
    { sat: 9.2, shift: 174, beat: 19, stops: [[1160, 1365]] },
    { sat: 9.1, shift: 530, beat: 0, stops: [[1490, 1290]] },
    { sat: 9.6, shift: 138, beat: 2, stops: [[1180, 1300], [1400, 1220]] },
  ],
  shallows: [
    { sat: 10.9, shift: 838, beat: 162, stops: [[1210, 210]] },
    { sat: 10.8, shift: 893, beat: 89, stops: [[1370, 1210]] },
    { sat: 10.7, shift: 965, beat: 157, stops: [[1260, 180]] },
    { sat: 10.5, shift: 183, beat: 194, stops: [[1060, 1360], [1670, 1190]] },
    { sat: 11, shift: 563, beat: 30, stops: [[1230, 260]] },
    { sat: 10.4, shift: 575, beat: 57, stops: [[1390, 1290]] },
    { sat: 10.2, shift: 1716, beat: 132, stops: [[1230, 180]] },
    { sat: 9.6, shift: 481, beat: 209, stops: [[1160, 1230], [1540, 1340]] },
  ],
  ice: [
    { sat: 11.9, shift: 307, beat: 71, stops: [[1140, 330]] },
    { sat: 10.4, shift: 523, beat: 32, stops: [[1270, 1330]] },
    { sat: 11.4, shift: 1657, beat: 113, stops: [[1330, 280]] },
    { sat: 13.8, shift: 212, beat: 105, stops: [[1060, 1300], [1550, 1280]] },
    { sat: 10.4, shift: 1389, beat: 112, stops: [[1340, 240]] },
    { sat: 10.3, shift: 1431, beat: 180, stops: [[1400, 1320]] },
    { sat: 10, shift: 589, beat: 32, stops: [[1380, 340]] },
    { sat: 12.6, shift: 224, beat: 10, stops: [[1100, 1350], [1460, 1240]] },
  ],
  ring: [
    { sat: 10.2, shift: 867, beat: 68, stops: [[1290, 180]] },
    { sat: 9.8, shift: 693, beat: 124, stops: [[1550, 1330]] },
    { sat: 10.1, shift: 282, beat: 48, stops: [[1190, 290], [1560, 280]] },
    { sat: 9.8, shift: 1126, beat: 28, stops: [[1200, 1280]] },
    { sat: 10.2, shift: 1181, beat: 30, stops: [[1310, 330]] },
    { sat: 12.6, shift: 1050, beat: 28, stops: [[1240, 1300]] },
    { sat: 12.2, shift: 1234, beat: 84, stops: [[1310, 190]] },
    { sat: 13.5, shift: 1460, beat: 195, stops: [[1110, 1310], [1620, 1330]] },
  ],
};
