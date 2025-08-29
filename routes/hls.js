const express = require("express");
const router = express.Router();
const ffmpeg = require("fluent-ffmpeg");
const fs = require("fs");
const { Fichier } = require("../models");
const path = require("path");
