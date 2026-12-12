/** The failures the CLI reports, one class per cause. */
import { Schema } from "effect";

type Brand = { readonly brand: unique symbol };

export class CliFailure extends Schema.TaggedError<CliFailure, Brand>()(
  "@ftrdotdev/effect-conventions/cli/errors/CliFailure",
  { message: Schema.String },
) {}

export class InvalidJson extends Schema.TaggedError<InvalidJson, Brand>()(
  "@ftrdotdev/effect-conventions/cli/errors/InvalidJson",
  { file: Schema.String, message: Schema.String },
) {}

export class CommandFailed extends Schema.TaggedError<CommandFailed, Brand>()(
  "@ftrdotdev/effect-conventions/cli/errors/CommandFailed",
  { command: Schema.String, exitCode: Schema.Finite, message: Schema.String },
) {}
