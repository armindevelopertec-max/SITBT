import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoAdendaAcademica } from '../../../entidades/adenda-academica.entidad';

export class CrearAdendaDto {
  @ApiProperty()
  @IsInt()
  estudianteId: number;

  @ApiPropertyOptional()
  @IsInt()
  @IsOptional()
  periodoId?: number;

  @ApiPropertyOptional()
  @IsInt()
  @IsOptional()
  inscripcionMateriaId?: number;

  @ApiProperty({ enum: TipoAdendaAcademica })
  @IsEnum(TipoAdendaAcademica)
  tipo: TipoAdendaAcademica;

  @ApiPropertyOptional({ example: 'notaDefinitiva' })
  @IsString()
  @IsOptional()
  @MaxLength(60)
  campoAfectado?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  motivo: string;

  @ApiPropertyOptional({ example: '65' })
  @IsOptional()
  valorAnterior?: string | number;

  @ApiPropertyOptional({ example: '72' })
  @IsOptional()
  valorNuevo?: string | number;

  @ApiPropertyOptional({ example: 'Resolución 045/2026' })
  @IsString()
  @IsOptional()
  @MaxLength(120)
  documentoReferencia?: string;
}
