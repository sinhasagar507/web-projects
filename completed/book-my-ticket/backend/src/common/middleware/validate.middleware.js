import { ApiError } from "../utils/ApiError.js";

function formatValidationErrors(error) {
  return error.details.map((detail) => ({
    message: detail.message,
    path: detail.path.length > 0 ? detail.path.join(".") : "value",
    type: detail.type,
  }));
}

export function validate(Dto) {
  return function validateRequest(req, res, next) {
    const segment = Dto.segment || "body";
    const validator = typeof Dto.validate === "function" ? Dto : null;

    if (!validator) {
      return next(new ApiError(500, "Invalid DTO configuration"));
    }

    const validationResult = validator.validate(req[segment]);

    if (validationResult.error) {
      return next(
        new ApiError(400, "Validation failed", {
          segment,
          errors: formatValidationErrors(validationResult.error),
        }),
      );
    }

    req.validated = req.validated || {};
    req.validated[segment] = validationResult.value;
    return next();
  };
}
