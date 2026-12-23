import type ts from 'typescript';
import type {
  InventoryEdge,
  InventoryNode,
  SourceLocation,
} from '../inventorySchema';
import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';
import type {
  SurfaceBinding,
  SurfaceDiagnostic,
  SurfaceEntry,
  SurfaceFlowStep,
  SurfaceSite,
} from '../surfaceSchema';

/** Frameはmountごとに別instanceとし、供給側の式と一緒に運ぶ。 */
type Frame = {
  ownerId: string;
  mountSiteIds: readonly string[];
  contextValues?: ReadonlyMap<
    ts.VariableDeclaration,
    { value: ts.Expression | undefined; frame: Frame }
  >;
  arrayItem?: ReadonlyMap<ts.Symbol, ts.Expression>;
  arraySites?: readonly { location: string; root: ts.Node }[];
  parameterCallbacks?: ReadonlyMap<
    ts.Symbol,
    ts.ArrowFunction | ts.FunctionExpression
  >;
};
type EntryRoot = { entry: SurfaceEntry; node: FunctionNode };
type BoundValue =
  | {
      kind: 'bound';
      expression: ts.Expression;
      frame: Frame;
      source: SourceLocation;
      sourceNode?: ts.Node;
      optional?: boolean;
      valueType?: ts.Type;
    }
  | { kind: 'absent' }
  | { kind: 'unknown'; node: ts.Node; optional?: boolean; valueType?: ts.Type }
  | { kind: 'runtime-local'; name: 'retry' | 'onChange' };
type Candidate = {
  entry: SurfaceEntry;
  site: SurfaceSite;
  frame: Frame;
  value: BoundValue;
  renderFlow: readonly SurfaceFlowStep[];
};
type ReadProp = (
  frame: Frame,
  reference: ts.Expression,
) => BoundValue | undefined;
type ReadLocalCondition = (
  frame: Frame,
  reference: ts.Expression,
) => { value: boolean; source: ts.BinaryExpression } | undefined;
type SurfaceExtractionInput = {
  context: SourceContext;
  index: SourceIndex;
  roots: EntryRoot[];
};
type SurfaceExtraction = {
  sites: SurfaceSite[];
  candidates: Candidate[];
  diagnostics: SurfaceDiagnostic[];
  readProp: ReadProp;
  readLocalCondition: ReadLocalCondition;
};
type CallbackResolutionInput = {
  context: SourceContext;
  index: SourceIndex;
  candidates: Candidate[];
  readProp: ReadProp;
  readLocalCondition?: ReadLocalCondition;
  nodes: InventoryNode[];
  edges: InventoryEdge[];
};
type CallbackResolution = {
  bindings: SurfaceBinding[];
  diagnostics: SurfaceDiagnostic[];
};

export type {
  BoundValue,
  CallbackResolution,
  CallbackResolutionInput,
  Candidate,
  EntryRoot,
  Frame,
  ReadLocalCondition,
  ReadProp,
  SurfaceExtraction,
  SurfaceExtractionInput,
};
