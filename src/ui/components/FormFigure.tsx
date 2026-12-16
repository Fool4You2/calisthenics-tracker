// The form figure: the 3D body when its model file is on this computer, the drawings otherwise.
// The model can't be published, so builds without it (the website) use the drawings. The choice
// is made when the app is built (see vite.config.ts), so a build only carries the one it uses.
import * as Drawn from "./FormFigure2D";
import * as Body3D from "./FormFigure3D";

/** True when this build shows moves on the 3D body. */
export const FORM_3D = __BODY_3D__;

const chosen: Pick<typeof Drawn, "FormFigure" | "FormViewer" | "hasForm"> = FORM_3D ? Body3D : Drawn;
export const FormFigure = chosen.FormFigure;
export const FormViewer = chosen.FormViewer;
export const hasForm = chosen.hasForm;
