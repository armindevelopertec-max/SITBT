import {
  IsString,
  IsOptional,
  IsDateString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CrearPeriodoDto {
  @ApiProperty({ example: 'I' })
  @IsString()
  @MaxLength(10)
  numero: string;

  @ApiPropertyOptional({ example: 'Primer Semestre' })
  @IsString()
  @IsOptional()
  @MaxLength(50)
  nombre?: string;

  @ApiProperty({ example: '2025-02-20' })
  @IsDateString()
  fechaInicio: string;

  @ApiProperty({ example: '2025-07-10' })
  @IsDateString()
  fechaFin: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notas?: string;
}

export class ActualizarPeriodoDto {
  @ApiPropertyOptional({ example: 'I' })
  @IsString()
  @IsOptional()
  @MaxLength(10)
  numero?: string;

  @ApiPropertyOptional({ example: 'Primer Semestre' })
  @IsString()
  @IsOptional()
  @MaxLength(50)
  nombre?: string;

  @ApiPropertyOptional({ example: '2025-02-20' })
  @IsDateString()
  @IsOptional()
  fechaInicio?: string;

  @ApiPropertyOptional({ example: '2025-07-10' })
  @IsDateString()
  @IsOptional()
  fechaFin?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notas?: string;
}

export class CerrarPeriodoDto {
  @ApiPropertyOptional({ example: 'Cierre del primer semestre' })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  motivo?: string;
}

export class ReabrirPeriodoDto {
  @ApiProperty({ example: 'Corrección de notas por error de carga' })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  motivo: string;
}

export class ArchivarPeriodoDto {
  @ApiPropertyOptional({ example: 'Actas consolidadas y firmadas' })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  motivo?: string;
}
