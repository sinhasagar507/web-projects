import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class CreateBookingDto extends BaseDto {
  static segment = "body";

  static schema = Joi.object({
    showId: Joi.string().uuid().required(),
    seatIds: Joi.array()
      .items(Joi.number().integer().positive().required())
      .min(1)
      .max(10)
      .unique()
      .required(),
  });
}

export default CreateBookingDto;
